import * as assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runPairedLab } from '../src/modules/simulation/ai-routing-lab/lab-runner';
import { LabConfig, POLICY_IDS } from '../src/modules/simulation/ai-routing-lab/lab-contract';
import { generateBenchmarkScenario } from '../src/modules/simulation/benchmark/benchmark-scenario.generator';
import { runBenchmarkScenario } from '../src/modules/simulation/benchmark/benchmark-runner';
import { ResearchEpisodeController } from '../src/modules/simulation/research-routing/research-episode.controller';
import { SystemCompatibilityPolicy } from '../src/modules/simulation/research-routing/system-compatibility.policy';
import { enumerateValidActions } from '../src/modules/simulation/research-routing/valid-action.enumerator';

const root = resolve(__dirname, '../..'), output = resolve(root, 'artifacts/ui-ai-3');
const hash = (path: string) => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
async function main() {
  mkdirSync(output, { recursive: true });
  const previous = JSON.parse(readFileSync(resolve(root, 'artifacts/ui-ai-3/prior-hashes.json'), 'utf8'));
  const protectedPaths = [...Object.keys(previous), 'Backend/src/modules/simulation/research-routing/heuristic-routing.policy.ts', 'Backend/src/modules/simulation/research-routing/hospital-lookahead-planner.ts'];
  const hashes = Object.fromEntries(protectedPaths.map(path => [path, hash(path)]));
  for (const path of Object.keys(previous)) assert.equal(hashes[path], previous[path].toLowerCase(), `Protected prior source ${path}`);
  const runs: any[] = [], parity: any[] = [];
  for (const policyId of POLICY_IDS) {
    const config: LabConfig = { policyId, baseline: 'SYSTEM', patientCount: 20, seed: 90003001, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS', roomAllocation: 'BALANCED' };
    const run = await runPairedLab(config);
    const d = run.results[1].diagnostics!;
    assert.equal(d.totalDecisions, 100); assert.equal(d.agreements! + d.disagreements!, 100); assert.equal(d.invalidActions, 0); assert.equal(d.missingDiagnostics, 0);
    assert.ok(run.totalPairedRuntimeMs >= run.results.reduce((n, r) => n + r.totalRuntimeMs, 0));
    for (const row of run.decisions as any[]) {
      assert.equal(row.agrees, row.selectedAction.visitStepId === row.systemOnCurrentState.visitStepId && row.selectedAction.roomId === row.systemOnCurrentState.roomId);
      assert.deepEqual(new SystemCompatibilityPolicy().decide(row.observation, enumerateValidActions(row.observation)).action, row.systemOnCurrentState);
      assert.equal(createHash('sha256').update(JSON.stringify(row.observation)).digest('hex'), row.observableStateHash);
    }
    const b = run.results[0], r = run.results[1];
    // At complete clearance, fixed total service work and fixed room count imply U/T = constant.
    const ratio = r.metrics.throughputPerSimHour / b.metrics.throughputPerSimHour;
    assert.ok(Math.abs(r.metrics.averageRoomUtilizationPct / b.metrics.averageRoomUtilizationPct - ratio) < 1e-10);
    assert.equal(r.rooms.reduce((n, room) => n + room.busyTimeMs, 0), b.rooms.reduce((n, room) => n + room.busyTimeMs, 0));
    runs.push({ config, ...run }); console.log(`${policyId}: actual diagnostics PASS`);
  }
  const two = runs.find(r => r.config.policyId === 'LOOKAHEAD_2'), three = runs.find(r => r.config.policyId === 'LOOKAHEAD_3');
  const lookahead = { sameScenario: two.scenarioHash === three.scenarioHash, fullSequenceIdentical: two.results[1].diagnostics.actionSequenceHash === three.results[1].diagnostics.actionSequenceHash, aggregateMetricsIdentical: JSON.stringify(two.results[1].metrics) === JSON.stringify(three.results[1].metrics) };
  const sequence = (run: any) => run.decisions.filter((d: any) => d.trajectory !== 'SYSTEM').map((d: any) => [d.patientId, d.simTimeMs, d.selectedAction]);
  // These demonstrations contain exactly 100 decisions, so the retained trace is complete.
  assert.equal(sequence(two).length, two.results[1].decisions);
  assert.equal(JSON.stringify(sequence(two)) === JSON.stringify(sequence(three)), lookahead.fullSequenceIdentical);
  // Exercise an already-supported configuration, without forcing or changing the categorical branch.
  const conditional = await runPairedLab({ policyId: 'CONDITIONAL_RR_SYSTEM', baseline: 'SYSTEM', patientCount: 4, seed: 90003002, workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS', roomAllocation: 'BALANCED' });
  assert.equal(conditional.results[1].diagnostics!.roundRobinBranches, 20);
  for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) for (const processingProfile of ['HOMOGENEOUS', 'HETEROGENEOUS'] as const) {
    const config = { workflow, processingProfile, seed: 90003060 + parity.length, patientCount: 4 };
    const scenario = generateBenchmarkScenario(config), c = new ResearchEpisodeController(), system = new SystemCompatibilityPolicy();
    c.resetScenario(structuredClone(scenario)); while (!c.isTerminated()) c.step(system.decide(c.getObservation()!, c.getValidActions()).action);
    const actual = c.getEpisodeMetrics(); c.close(); assert.deepEqual(actual.metrics, runBenchmarkScenario(scenario, 'SYSTEM').metrics);
    const queued = new Map<string, number>(), arrived = new Map<string, number>(), waits: number[] = [], los: number[] = [];
    for (const e of actual.events) {
      const key = `${e.patientId}/${e.serviceId}`;
      if (e.type === 'QUEUED') queued.set(key, e.simTimeMs);
      if (e.type === 'SERVICE_STARTED') { assert.ok(queued.has(key)); waits.push(e.simTimeMs - queued.get(key)!); queued.delete(key); }
      if (e.type === 'ARRIVED') arrived.set(e.patientId!, e.simTimeMs);
      if (e.type === 'PATIENT_COMPLETED') los.push(e.simTimeMs - arrived.get(e.patientId!)!);
    }
    assert.equal(waits.length, 20); assert.equal(los.length, 4);
    const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
    assert.equal(sum(waits) / waits.length, actual.metrics.averageWaitingTimeMs);
    assert.equal(waits.sort((a, b) => a - b)[Math.ceil(waits.length * .95) - 1], actual.metrics.p95WaitingTimeMs);
    assert.equal(sum(los) / los.length, actual.metrics.averageLengthOfStayMs);
    assert.equal(4 / (actual.simulationTimeMs / 3600000), actual.metrics.throughputPerSimHour);
    assert.ok(Math.abs(sum(actual.rooms.map(r => r.busyTimeMs)) / (actual.rooms.length * actual.simulationTimeMs) * 100 - actual.metrics.averageRoomUtilizationPct) < 1e-10);
    parity.push({ config, metricReconstruction: 'PASS', systemParity: 'PASS', waitObservations: waits.length, losObservations: los.length, simulationTimeMs: actual.simulationTimeMs });
  }
  for (const path of protectedPaths) assert.equal(hash(path), hashes[path]);
  writeFileSync(resolve(output, 'execution.json'), JSON.stringify({ verifiedAt: new Date().toISOString(), runs, conditionalActivation: conditional, lookahead, parity, protectedHashes: hashes, protectedSourcesUnchanged: true, trainingExecuted: false, protectedSeedsExecuted: false }, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
