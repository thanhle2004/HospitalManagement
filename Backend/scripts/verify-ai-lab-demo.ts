import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateBenchmarkScenario } from '../src/modules/simulation/benchmark/benchmark-scenario.generator';
import { runBenchmarkScenario } from '../src/modules/simulation/benchmark/benchmark-runner';
import { ResearchEpisodeController } from '../src/modules/simulation/research-routing/research-episode.controller';
import { SystemCompatibilityPolicy } from '../src/modules/simulation/research-routing/system-compatibility.policy';
import { runPairedLab } from '../src/modules/simulation/ai-routing-lab/lab-runner';
import { repositoryRoot } from '../src/modules/simulation/ai-routing-lab/lab-paths';
import { LabConfig } from '../src/modules/simulation/ai-routing-lab/lab-contract';

async function main() {
  const parity: unknown[] = [], inference: unknown[] = [];
  for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) for (const processingProfile of ['HOMOGENEOUS', 'HETEROGENEOUS'] as const) {
    const config = { patientCount: 4, seed: 90_002_060 + parity.length, workflow, processingProfile };
    const scenario = generateBenchmarkScenario(config), expected = runBenchmarkScenario(scenario, 'SYSTEM');
    const controller = new ResearchEpisodeController(), system = new SystemCompatibilityPolicy(); controller.resetScenario(structuredClone(scenario));
    while (!controller.isTerminated()) controller.step(system.decide(controller.getObservation()!, controller.getValidActions()).action);
    const actual = controller.getEpisodeMetrics(); controller.close();
    if (JSON.stringify(actual.metrics) !== JSON.stringify(expected.metrics)) throw new Error('SYSTEM parity failed');
    const queued = new Map<string, number>(), waits: number[] = [];
    for (const event of actual.events) {
      const key = `${event.patientId}/${event.serviceId}`;
      if (event.type === 'QUEUED') queued.set(key, event.simTimeMs);
      if (event.type === 'SERVICE_STARTED') { const entered = queued.get(key); if (entered === undefined) throw new Error('Missing queue entry'); waits.push(event.simTimeMs - entered); queued.delete(key); }
    }
    const sorted = [...waits].sort((a, b) => a - b);
    if (queued.size || waits.length !== 20 || waits.reduce((a, b) => a + b, 0) / waits.length !== actual.metrics.averageWaitingTimeMs || sorted[Math.ceil(waits.length * .95) - 1] !== actual.metrics.p95WaitingTimeMs) throw new Error('Physical queue waiting metric reconstruction failed');
    parity.push({ config, status: 'PASS', serviceWaitObservations: waits.length, metricDefinition: 'SERVICE_STARTED minus QUEUED (room queue entry)', metrics: actual.metrics });
  }
  for (const [index, policyId] of (['INITIAL_PPO', 'CANDIDATE_PPO', 'CANDIDATE_VALUE'] as const).entries()) {
    const config: LabConfig = { policyId, baseline: 'SYSTEM', patientCount: 4, seed: 90_002_071 + index, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS', roomAllocation: 'BALANCED' };
    const first = await runPairedLab(config), second = await runPairedLab(config);
    const actions = (run: typeof first) => run.decisions.map((row: any) => [row.trajectory, row.simTimeMs, row.selectedAction, row.systemOnCurrentState]);
    if (JSON.stringify(actions(first)) !== JSON.stringify(actions(second)) || JSON.stringify(first.results.map(r => r.metrics)) !== JSON.stringify(second.results.map(r => r.metrics))) throw new Error('Deterministic inference replay failed');
    const workloadHash = createHash('sha256').update(JSON.stringify(generateBenchmarkScenario(config))).digest('hex');
    if (first.results.some(row => row.scenarioHash !== workloadHash)) throw new Error('Exogenous scenario mismatch');
    inference.push({ config, status: 'PASS', deterministicActions: true, deterministicMetrics: true, scenarioHash: workloadHash, checkpoint: first.checkpoint, parameterIntegrity: first.parameterIntegrity, results: first.results });
    console.log(`${policyId}: frozen deterministic inference and paired workload PASS`);
  }
  const output = resolve(repositoryRoot(), 'artifacts/ui-ai-2'); mkdirSync(output, { recursive: true });
  writeFileSync(resolve(output, 'fairness-inference.json'), JSON.stringify({ parity, inference, protectedSeedsExecuted: false, trainingExecuted: false, verifiedAt: new Date().toISOString() }, null, 2));
  console.log('Six fresh-seed SYSTEM parity and physical-wait reconstruction cells passed');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
