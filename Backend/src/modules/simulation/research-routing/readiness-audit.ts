import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { buildActionCatalog } from './action-mask';
import { encodeObservation } from './observation-encoder';
import { RandomValidPolicy } from './random-valid.policy';
import { ResearchEpisodeController } from './research-episode.controller';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)] ?? 0;
}

function reconstructWaitingMs(events: ReturnType<ResearchEpisodeController['getEpisodeMetrics']>['events']): number {
  const queued = new Map<string, number>(); let total = 0;
  for (const event of events) {
    const key = `${event.patientId}\u0000${event.serviceId}`;
    if (event.type === 'QUEUED') queued.set(key, event.simTimeMs);
    if (event.type === 'SERVICE_STARTED') { const entered = queued.get(key); if (entered === undefined) throw new Error(`Missing queue entry for ${key}`); total += event.simTimeMs - entered; queued.delete(key); }
  }
  if (queued.size) throw new Error('Incomplete queue trace during reward reconstruction');
  return total;
}

const validCounts: number[] = []; const featureMin = new Array<number>(1249).fill(Infinity); const featureMax = new Array<number>(1249).fill(-Infinity);
const rewardCases: object[] = []; const replayDigests: string[] = [];
for (const processingProfile of ['HOMOGENEOUS', 'HETEROGENEOUS'] as const) for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) for (const seed of [31_000_001, 31_000_002, 31_000_003]) {
  const scenario = generateBenchmarkScenario({ patientCount: 20, workflow, processingProfile, seed });
  const controller = new ResearchEpisodeController(); controller.resetScenario(scenario); const policy = new RandomValidPolicy(seed); let reward = 0; const snapshots: object[] = [];
  while (!controller.isTerminated()) {
    const observation = controller.getObservation()!; const valid = controller.getValidActions(); const mask = controller.getActionMask();
    const selected = mask.mask.flatMap((value, index) => value ? [mask.catalog[index]] : []);
    if (new Set(mask.catalog.map((action) => `${action.visitStepId}/${action.roomId}`)).size !== mask.catalog.length) throw new Error('Duplicate action catalog entry');
    if (JSON.stringify(selected) !== JSON.stringify(valid.actions)) throw new Error('Action mask is not bijective with valid actions');
    validCounts.push(valid.actions.length); const encoded = encodeObservation(observation);
    encoded.forEach((value, index) => { featureMin[index] = Math.min(featureMin[index], value); featureMax[index] = Math.max(featureMax[index], value); });
    snapshots.push({ observation, mask: mask.mask }); const decision = policy.decide(observation, valid); reward += controller.step(decision.action).reward;
  }
  const result = controller.getEpisodeMetrics(); const reconstructedMs = reconstructWaitingMs(result.events);
  if (reward !== -reconstructedMs / 1000) throw new Error(`Reward mismatch: ${reward} vs ${-reconstructedMs / 1000}`);
  rewardCases.push({ processingProfile, workflow, seed, reward, reconstructedWaitingMs: reconstructedMs });
  replayDigests.push(JSON.stringify({ snapshots, metrics: result.metrics, events: result.events }));
  if (buildActionCatalog(scenario).length !== 10) throw new Error('Unexpected frozen scenario catalog size');
}

function replay(policySeed: number): string {
  const scenario = generateBenchmarkScenario({ patientCount: 20, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS', seed: 31_000_099 });
  const controller = new ResearchEpisodeController(); controller.resetScenario(scenario); const policy = new RandomValidPolicy(policySeed); const trace: object[] = [];
  while (!controller.isTerminated()) { const observation = controller.getObservation()!; const valid = controller.getValidActions(); const mask = controller.getActionMask().mask; const action = policy.decide(observation, valid).action; const transition = controller.step(action); trace.push({ observation, mask, action, reward: transition.reward, terminated: transition.terminated }); }
  return JSON.stringify({ trace, result: controller.getEpisodeMetrics() });
}
const replayA = replay(77); const replayB = replay(77); const replayDifferentPolicy = replay(78);
if (replayA !== replayB) throw new Error('Identical replay inputs diverged');
if (replayA === replayDifferentPolicy) throw new Error('Different policy seeds did not change the trajectory');

const nonZeroRanges = featureMin.flatMap((minimum, index) => Number.isFinite(minimum) && (minimum !== 0 || featureMax[index] !== 0) ? [{ index, minimum, maximum: featureMax[index] }] : []);
const report = JSON.stringify({
  schemaVersion: 1, generatedAt: new Date().toISOString(), status: 'PASS', episodes: rewardCases.length,
  rewardAudit: { status: 'PASS', cases: rewardCases },
  actionMaskAudit: { status: 'PASS', decisions: validCounts.length, minimum: Math.min(...validCounts), median: percentile(validCounts, .5), p95: percentile(validCounts, .95), p99: percentile(validCounts, .99), maximum: Math.max(...validCounts), catalogSlotsUsed: 10, actionSpaceSize: 4096 },
  observationAudit: { status: 'PASS', size: 1249, activeFeatureRanges: nonZeroRanges },
  deterministicReplay: { status: 'PASS', identicalReplay: replayA === replayB, differentPolicySeedChangesTrajectory: replayA !== replayDifferentPolicy, representativeEpisodeDigestCount: new Set(replayDigests).size },
}, null, 2);
const outputArgument = process.argv.find((argument) => argument.startsWith('--output='));
if (outputArgument) { const output = resolve(outputArgument.slice('--output='.length)); mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, `${report}\n`, 'utf8'); }
process.stdout.write(report);
