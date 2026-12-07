import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { BenchmarkMetrics, BenchmarkRunResult, ProcessingProfile, WorkflowDependencyType } from '../benchmark/benchmark.types';
import { applyResearchScenarioVariant } from './research-scenario-variant';
import { ResearchEpisodeController, ResearchEpisodeSnapshotV1 } from './research-episode.controller';
import { RoutingAction, RoutingObservation } from './research-routing.types';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';

type Allocation = 'BALANCED' | 'UNEVEN';
interface Config { schemaVersion: number; patientCount: number; scenarioSeeds: number[]; workflows: WorkflowDependencyType[]; processingProfiles: ProcessingProfile[];
  roomAllocations: Allocation[]; unevenServiceRoomCounts: Record<string, number>; snapshotDecisionOrdinals: number[]; maximumSnapshots: number;
  maximumAlternativesPerSnapshot: number; episodeDecisionTimeout: number; totalBranchEvaluationBudget: number; continuationPolicy: string; }
interface Outcome extends BenchmarkMetrics { totalAccumulatedWaitingTimeMs: number; episodeDurationMs: number; invalidActionCount: number; eventHistoryHash: string; trajectoryHash: string; }
interface SelectedAlternative { action: RoutingAction; categories: string[]; estimatedWaitMs: number; }

const ROOT = resolve(__dirname, '../../../../..');
const config = JSON.parse(readFileSync(resolve(ROOT, 'research_rl/counterfactual-config.v1.json'), 'utf8')) as Config;
const out = resolve(ROOT, 'research_rl/artifacts/counterfactual-v1');
const system = new SystemCompatibilityPolicy();
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const actionKey = (action: RoutingAction) => `${action.visitStepId}/${action.roomId}`;
const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]); const quote = (value: unknown) => { const text = value === null || value === undefined ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  return `${keys.join(',')}\n${rows.map((row) => keys.map((key) => quote(row[key])).join(',')).join('\n')}\n`;
};

function estimatedWaitMs(observation: RoutingObservation, action: RoutingAction): number {
  const step = observation.steps.find((item) => item.visitStepId === action.visitStepId)!;
  const room = observation.rooms.find((item) => item.roomId === action.roomId)!;
  return (room.inServiceCount + room.waitingCount) * step.expectedAverageProcessTimeSeconds * 1000;
}

function run(snapshot: ResearchEpisodeSnapshotV1, initialAction: RoutingAction): { outcome: Outcome; trace: unknown[]; result: BenchmarkRunResult } {
  const controller = new ResearchEpisodeController(); controller.restore(snapshot); const trace: unknown[] = [];
  let action = initialAction; let decisions = 0;
  while (!controller.isTerminated()) {
    if (++decisions > config.episodeDecisionTimeout) throw new Error('Counterfactual branch exceeded decision timeout');
    const observation = controller.getObservation()!; const valid = controller.getValidActions(); const mask = controller.getActionMask();
    if (!valid.actions.some((candidate) => actionKey(candidate) === actionKey(action))) throw new Error('Branch attempted an invalid assignment');
    const step = controller.step(action); trace.push({ observation, valid, mask, action, reward: step.reward, info: step.info });
    if (!controller.isTerminated()) action = system.decide(controller.getObservation()!, controller.getValidActions()).action;
  }
  const result = controller.getEpisodeMetrics(); const finalState = controller.snapshot();
  if (result.metrics.completedPatientCount !== result.patientCount) throw new Error('Counterfactual branch terminated incompletely');
  const outcome: Outcome = { ...result.metrics, totalAccumulatedWaitingTimeMs: finalState.waits.reduce((sum, value) => sum + value, 0),
    episodeDurationMs: result.simulationTimeMs, invalidActionCount: 0, eventHistoryHash: hash(result.events), trajectoryHash: hash(trace) };
  return { outcome, trace, result };
}

function alternatives(observation: RoutingObservation, actions: readonly RoutingAction[], selected: RoutingAction, seed: number, ordinal: number): SelectedAlternative[] {
  const base = actionKey(selected); const waits = new Map(actions.map((action) => [actionKey(action), estimatedWaitMs(observation, action)]));
  const sorted = [...actions].sort((left, right) => waits.get(actionKey(left))! - waits.get(actionKey(right))! || actionKey(left).localeCompare(actionKey(right)));
  const choices: Array<[string, RoutingAction | undefined]> = [
    ['SECOND_LOWEST_WAIT', sorted.filter((action) => actionKey(action) !== base)[0]],
    ['DIFFERENT_ROOM', actions.find((action) => action.visitStepId === selected.visitStepId && action.roomId !== selected.roomId)],
    ['DIFFERENT_STEP', actions.find((action) => action.visitStepId !== selected.visitStepId)],
  ];
  const pool = actions.filter((action) => actionKey(action) !== base); choices.push(['SEEDED_RANDOM', pool.length ? pool[(seed + ordinal) % pool.length] : undefined]);
  const dedup = new Map<string, SelectedAlternative>();
  for (const [category, action] of choices) if (action) { const key = actionKey(action); const existing = dedup.get(key); if (existing) existing.categories.push(category); else dedup.set(key, { action, categories: [category], estimatedWaitMs: waits.get(key)! }); }
  return [...dedup.values()].slice(0, config.maximumAlternativesPerSnapshot);
}

function deltaRows(prefix: string, baseline: Outcome, alternative: Outcome): Record<string, number> {
  const result: Record<string, number> = {};
  for (const key of ['averageWaitingTimeMs', 'p95WaitingTimeMs', 'maxWaitingTimeMs', 'averageLengthOfStayMs', 'throughputPerSimHour', 'averageRoomUtilizationPct', 'completedPatientCount', 'totalAccumulatedWaitingTimeMs', 'episodeDurationMs', 'invalidActionCount'] as const) {
    result[`${prefix}${key[0].toUpperCase()}${key.slice(1)}`] = alternative[key] - baseline[key];
  }
  return result;
}

function main(): void {
  if (config.schemaVersion !== 1 || config.scenarioSeeds.some((seed) => seed >= 20261001 && seed <= 20261030)) throw new Error('Invalid or frozen counterfactual configuration');
  mkdirSync(out, { recursive: false });
  const snapshots: Array<{ id: string; seed: number; workflow: WorkflowDependencyType; profile: ProcessingProfile; allocation: Allocation; ordinal: number; snapshot: ResearchEpisodeSnapshotV1 }> = [];
  let designIndex = 0;
  for (const workflow of config.workflows) for (const profile of config.processingProfiles) for (const allocation of config.roomAllocations) {
    const seed = config.scenarioSeeds[designIndex++]; let scenario = generateBenchmarkScenario({ patientCount: config.patientCount, workflow, processingProfile: profile, seed });
    if (allocation === 'UNEVEN') scenario = applyResearchScenarioVariant(scenario, { id: 'COUNTERFACTUAL_UNEVEN_V1', serviceRoomCounts: config.unevenServiceRoomCounts });
    const controller = new ResearchEpisodeController(); controller.resetScenario(scenario); let ordinal = 0;
    while (!controller.isTerminated()) {
      const observation = controller.getObservation()!; const valid = controller.getValidActions();
      if (config.snapshotDecisionOrdinals.includes(ordinal) && valid.actions.length > 1 && snapshots.length < config.maximumSnapshots) snapshots.push({ id: `CF-${String(snapshots.length + 1).padStart(3, '0')}`, seed, workflow, profile, allocation, ordinal, snapshot: controller.snapshot() });
      controller.step(system.decide(observation, valid).action); ordinal++;
    }
  }
  if (designIndex !== config.scenarioSeeds.length) throw new Error('Scenario seed count does not match factorial design');
  const parity: Record<string, unknown>[] = [];
  for (const item of snapshots) {
    const observation = (() => { const c = new ResearchEpisodeController(); c.restore(item.snapshot); return c.getObservation()!; })();
    const selected = system.decide(observation, (() => { const c = new ResearchEpisodeController(); c.restore(item.snapshot); return c.getValidActions(); })()).action;
    const first = run(item.snapshot, selected); const second = run(item.snapshot, selected);
    const exact = JSON.stringify(first) === JSON.stringify(second);
    parity.push({ snapshotId: item.id, scenarioSeed: item.seed, workflow: item.workflow, processingProfile: item.profile, roomAllocation: item.allocation,
      decisionOrdinal: item.ordinal, decisionTimeMs: item.snapshot.now, snapshotHash: hash(item.snapshot), exactTrajectoryParity: exact,
      eventHistoryHash: first.outcome.eventHistoryHash, trajectoryHash: first.outcome.trajectoryHash });
    if (!exact) { writeFileSync(resolve(out, 'replay-parity-report.json'), JSON.stringify({ schemaVersion: 1, passed: false, rows: parity }, null, 2)); throw new Error(`Replay parity failed for ${item.id}`); }
  }
  writeFileSync(resolve(out, 'replay-parity-report.json'), JSON.stringify({ schemaVersion: 1, passed: true, snapshots: snapshots.length, repeatedRestorations: snapshots.length, strictExceptions: [], rows: parity }, null, 2));
  const branches: Record<string, unknown>[] = []; let branchCount = 0;
  for (const item of snapshots) {
    const controller = new ResearchEpisodeController(); controller.restore(item.snapshot); const observation = controller.getObservation()!; const valid = controller.getValidActions();
    const selected = system.decide(observation, valid).action; const baseline = run(item.snapshot, selected); const systemWait = estimatedWaitMs(observation, selected);
    for (const alternative of alternatives(observation, valid.actions, selected, item.seed, item.ordinal)) {
      if (++branchCount + snapshots.length > config.totalBranchEvaluationBudget) throw new Error('Branch budget exceeded');
      const alt = run(item.snapshot, alternative.action); const delta = alt.outcome.averageWaitingTimeMs - baseline.outcome.averageWaitingTimeMs;
      const change = alternative.action.visitStepId === selected.visitStepId ? 'ROOM_ONLY' : alternative.action.roomId === selected.roomId ? 'STEP_ONLY' : 'STEP_AND_ROOM';
      branches.push({ snapshotId: item.id, scenarioSeed: item.seed, workflow: item.workflow, processingProfile: item.profile, roomAllocation: item.allocation,
        decisionOrdinal: item.ordinal, decisionTimeMs: item.snapshot.now, patientId: observation.patientId, validActionCount: valid.actions.length,
        congestion: observation.rooms.some((room) => room.waitingCount > 0) ? 'CONGESTED' : 'UNCONGESTED', snapshotHash: hash(item.snapshot), replayParityStatus: 'PASS',
        continuationPolicy: config.continuationPolicy, systemCandidate: actionKey(selected), alternativeCandidate: actionKey(alternative.action), selectionCategories: alternative.categories.join('|'),
        actionChangeType: change, systemEstimatedWaitingMs: systemWait, alternativeEstimatedWaitingMs: alternative.estimatedWaitMs,
        estimatedWaitingDeltaMs: alternative.estimatedWaitMs - systemWait, equalEstimatedWaitingTime: alternative.estimatedWaitMs === systemWait,
        baselineAverageWaitingTimeMs: baseline.outcome.averageWaitingTimeMs, alternativeAverageWaitingTimeMs: alt.outcome.averageWaitingTimeMs,
        outcomeClass: delta < 0 ? 'IMPROVED' : delta > 0 ? 'DEGRADED' : 'TIED', ...deltaRows('delta', baseline.outcome, alt.outcome),
        baselineP95WaitingTimeMs: baseline.outcome.p95WaitingTimeMs, alternativeP95WaitingTimeMs: alt.outcome.p95WaitingTimeMs,
        baselineMaxWaitingTimeMs: baseline.outcome.maxWaitingTimeMs, alternativeMaxWaitingTimeMs: alt.outcome.maxWaitingTimeMs,
        baselineAverageLengthOfStayMs: baseline.outcome.averageLengthOfStayMs, alternativeAverageLengthOfStayMs: alt.outcome.averageLengthOfStayMs,
        baselineThroughputPerSimHour: baseline.outcome.throughputPerSimHour, alternativeThroughputPerSimHour: alt.outcome.throughputPerSimHour,
        baselineAverageRoomUtilizationPct: baseline.outcome.averageRoomUtilizationPct, alternativeAverageRoomUtilizationPct: alt.outcome.averageRoomUtilizationPct,
        baselineCompletedPatientCount: baseline.outcome.completedPatientCount, alternativeCompletedPatientCount: alt.outcome.completedPatientCount,
        baselineTotalAccumulatedWaitingTimeMs: baseline.outcome.totalAccumulatedWaitingTimeMs, alternativeTotalAccumulatedWaitingTimeMs: alt.outcome.totalAccumulatedWaitingTimeMs,
        baselineEpisodeDurationMs: baseline.outcome.episodeDurationMs, alternativeEpisodeDurationMs: alt.outcome.episodeDurationMs,
        baselineInvalidActionCount: 0, alternativeInvalidActionCount: 0, baselineEventHistoryHash: baseline.outcome.eventHistoryHash,
        alternativeEventHistoryHash: alt.outcome.eventHistoryHash, baselineTrajectoryHash: baseline.outcome.trajectoryHash, alternativeTrajectoryHash: alt.outcome.trajectoryHash });
    }
  }
  writeFileSync(resolve(out, 'branch-level-results.csv'), csv(branches));
  const dimensions = ['scenarioSeed', 'workflow', 'processingProfile', 'roomAllocation', 'selectionCategories', 'actionChangeType']; const aggregates: Record<string, unknown>[] = [];
  for (const dimension of dimensions) for (const value of [...new Set(branches.map((row) => row[dimension]))]) {
    const group = branches.filter((row) => row[dimension] === value); const deltas = group.map((row) => Number(row.deltaAverageWaitingTimeMs));
    aggregates.push({ dimension, value, comparisons: group.length, improved: group.filter((row) => row.outcomeClass === 'IMPROVED').length,
      degraded: group.filter((row) => row.outcomeClass === 'DEGRADED').length, tied: group.filter((row) => row.outcomeClass === 'TIED').length,
      improvementFrequency: group.filter((row) => row.outcomeClass === 'IMPROVED').length / group.length,
      meanDeltaAverageWaitingTimeMs: deltas.reduce((a, b) => a + b, 0) / deltas.length,
      medianDeltaAverageWaitingTimeMs: [...deltas].sort((a, b) => a - b)[Math.floor(deltas.length / 2)],
      worstDegradationMs: Math.max(...deltas), bestImprovementMs: Math.min(...deltas) });
  }
  writeFileSync(resolve(out, 'opportunity-breakdown.csv'), csv(aggregates));
  const byScenario = aggregates.filter((row) => row.dimension === 'scenarioSeed'); writeFileSync(resolve(out, 'scenario-level-aggregates.csv'), csv(byScenario));
  const scenarioMeans = byScenario.map((row) => Number(row.meanDeltaAverageWaitingTimeMs)); const mean = scenarioMeans.reduce((a, b) => a + b, 0) / scenarioMeans.length;
  const sd = Math.sqrt(scenarioMeans.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, scenarioMeans.length - 1)); const half = 1.96 * sd / Math.sqrt(scenarioMeans.length);
  const statistical = { schemaVersion: 1, independentScenarioSeeds: scenarioMeans.length, comparisonRows: branches.length, clusterUnit: 'scenario seed',
    scenarioMeanDeltaAverageWaitingTimeMs: mean, normalApproximation95PctCI: [mean - half, mean + half], scenarioMeanStandardDeviation: sd,
    improvedComparisons: branches.filter((row) => row.outcomeClass === 'IMPROVED').length, degradedComparisons: branches.filter((row) => row.outcomeClass === 'DEGRADED').length,
    tiedComparisons: branches.filter((row) => row.outcomeClass === 'TIED').length,
    caveat: 'Small bounded diagnostic; interval uses independent scenario-level means and is not a population-wide optimality claim.' };
  writeFileSync(resolve(out, 'statistical-analysis.json'), JSON.stringify(statistical, null, 2));
  const examples = [...branches].sort((a, b) => Number(a.deltaAverageWaitingTimeMs) - Number(b.deltaAverageWaitingTimeMs)).slice(0, 10);
  writeFileSync(resolve(out, 'counterfactual-examples.json'), JSON.stringify({ schemaVersion: 1, examples }, null, 2));
  writeFileSync(resolve(out, 'sampling-report.json'), JSON.stringify({ schemaVersion: 1, factorialScenarios: designIndex, snapshots: snapshots.length,
    branchEvaluations: snapshots.length + branches.length, alternativeComparisons: branches.length, samplingRule: config.snapshotDecisionOrdinals,
    snapshotDistribution: Object.fromEntries(['workflow', 'processingProfile', 'roomAllocation', 'decisionOrdinal'].map((key) => [key,
      [...new Set(parity.map((row) => String(row[key])))].map((value) => ({ value, count: parity.filter((row) => String(row[key]) === value).length }))])),
    alternativeComparisonDistribution: aggregates.filter((row) => ['workflow', 'processingProfile', 'roomAllocation'].includes(String(row.dimension))) }, null, 2));
  console.log(JSON.stringify({ snapshots: snapshots.length, branches: branches.length, parity: 'PASS', statistical }, null, 2));
}

main();
