import { LabConfigSchema, LabConfig } from './lab-contract';
import { runPairedLab } from './lab-runner';
import { runBenchmarkScenario } from '../benchmark/benchmark-runner';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { InferenceWorker } from './inference-worker';
import { discoverPolicies } from './policy-registry';
import { researchHistory } from './research-history';
import { AiRoutingLabService } from './lab.service';
import { AiRoutingLabController } from './lab.controller';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { SimulationEnabledGuard } from '../simulation-enabled.guard';
import * as fs from 'node:fs';

const config: LabConfig = { policyId: 'RESIDUAL_WORKLOAD_ETA', baseline: 'SYSTEM', patientCount: 4, seed: 90_000_002, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS', roomAllocation: 'BALANCED' };
describe('AI Routing Lab isolation and execution', () => {
  it.each([20261001, 5002001, 5601001, 5601036, -1, 100000000])('rejects non-demonstration seed %s', seed => {
    expect(LabConfigSchema.safeParse({ ...config, seed }).success).toBe(false);
  });
  it.each([{ patientCount: 201 }, { patientCount: 0 }, { patientCount: 1.5 }, { checkpoint: '../../model.zip' }, { policyId: 'ORACLE' }, { baseline: 'RANDOM' }])('rejects unsupported input %j', change => {
    expect(LabConfigSchema.safeParse({ ...config, ...change }).success).toBe(false);
  });
  it.each(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const)('preserves SYSTEM parity and paired conditions for %s', async workflow => {
    const actual = await runPairedLab({ ...config, workflow });
    const baseline = runBenchmarkScenario(generateBenchmarkScenario({ ...config, workflow }), 'SYSTEM');
    expect(actual.results[0].metrics).toEqual(baseline.metrics);
    expect(actual.results[0].scenarioHash).toBe(actual.results[1].scenarioHash);
    expect(actual.results.every(r => r.completedServiceWaitObservations === 20 && r.invalidActions === 0)).toBe(true);
    expect(actual.decisions).toHaveLength(40);
  });
  it.each(['RESIDUAL_WORKLOAD_ETA', 'PROJECTED_WORKLOAD', 'CONDITIONAL_RR_SYSTEM', 'LOOKAHEAD_2', 'LOOKAHEAD_3'] as const)('runs real closed-loop %s without neural dependencies', async policyId => {
    const run = await runPairedLab({ ...config, policyId, roomAllocation: 'UNEVEN' });
    expect(run.results[1].metrics.completedPatientCount).toBe(4);
    expect(run.results[1].inferenceLatencyMs).toBeNull();
    expect(run.roomConfiguration).toHaveLength(8);
  });
  it('stops cancellation before reporting results', async () => {
    const abort = new AbortController(); abort.abort();
    await expect(runPairedLab(config, undefined, abort.signal)).rejects.toThrow('cancelled');
  });
  it('does not silently substitute SYSTEM when inference fails', async () => {
    jest.spyOn(InferenceWorker.prototype, 'start').mockRejectedValueOnce(new Error('checkpoint incompatible'));
    await expect(runPairedLab({ ...config, policyId: 'CANDIDATE_PPO' })).rejects.toThrow('checkpoint incompatible');
    jest.restoreAllMocks();
  });
  it('rejects masked/out-of-catalog inference output', async () => {
    jest.spyOn(InferenceWorker.prototype, 'start').mockResolvedValue({});
    jest.spyOn(InferenceWorker.prototype, 'predict').mockResolvedValue({ action: 4095, latencyMs: 1 });
    await expect(runPairedLab({ ...config, policyId: 'CANDIDATE_PPO' })).rejects.toThrow('Invalid inference action');
    jest.restoreAllMocks();
  });
  it('separates missing dependencies from historical validation and discovers executables', async () => {
    jest.spyOn(InferenceWorker.prototype, 'start').mockRejectedValue(new Error("ModuleNotFoundError: No module named 'torch'"));
    const policies = await discoverPolicies();
    expect(policies.filter(p => p.trainingRequirement).every(p => !p.available && p.availability === 'Missing Runtime Dependency')).toBe(true);
    expect(policies.filter(p => !p.trainingRequirement).every(p => p.available)).toBe(true);
    expect(policies.every(p => p.researchOnly)).toBe(true);
    jest.restoreAllMocks();
  });
  it('does not load models on the initial nonblocking capability response', async () => {
    const start = jest.spyOn(InferenceWorker.prototype, 'start');
    const policies = await discoverPolicies(false);
    expect(policies.filter(p => p.trainingRequirement).every(p => !p.available && p.availability === 'Checking readiness')).toBe(true);
    expect(start).not.toHaveBeenCalled(); jest.restoreAllMocks();
  });
  it('reports a genuinely missing registered checkpoint without attempting to load it', async () => {
    const exists = fs.existsSync;
    jest.spyOn(fs, 'existsSync').mockImplementation(path => String(path).includes('candidate-v2') && String(path).endsWith('model-final.zip') ? false : exists(path));
    jest.spyOn(InferenceWorker.prototype, 'start').mockResolvedValue({});
    const policies = await discoverPolicies();
    expect(policies.find(p => p.policyId === 'CANDIDATE_PPO')).toMatchObject({ available: false, availability: 'Missing Checkpoint' });
    jest.restoreAllMocks();
  });
  it('reports an incompatible feature schema without exposing a runnable model', async () => {
    jest.spyOn(InferenceWorker.prototype, 'start').mockRejectedValue(new Error('Incompatible Schema: candidate normalization manifest'));
    const policies = await discoverPolicies();
    expect(policies.filter(p => p.trainingRequirement).every(p => !p.available && p.availability === 'Incompatible Schema')).toBe(true);
    jest.restoreAllMocks();
  });
  it('keeps research endpoints behind the existing simulator guard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AiRoutingLabController)).toContain(SimulationEnabledGuard);
    expect(Reflect.getMetadata('permissions', AiRoutingLabController)).toEqual(['simulation.manage']);
  });
  it('loads actual reports and the unexecuted confirmation record', () => {
    const history = researchHistory();
    expect(history.phases.length).toBeGreaterThanOrEqual(19);
    expect(history.artifacts.find(a => a.source.endsWith('/confirmation-results.json'))?.data).toMatchObject({ status: 'NOT_RUN', authorized: false });
    expect(history.phases.find(p => p.source.includes('6a'))?.content).toContain('NO LOOKAHEAD IMPROVEMENT');
  });
  it('validates run lookup paths and input without launching jobs', async () => {
    const lab = new AiRoutingLabService();
    expect(() => lab.get('../../secret')).toThrow('Unknown research run');
    await expect(lab.start({ ...config, patientCount: 1001 })).rejects.toThrow();
  });
});
