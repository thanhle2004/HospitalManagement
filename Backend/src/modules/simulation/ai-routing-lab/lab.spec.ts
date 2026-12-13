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
// Registered checkpoints are research artifacts that are not part of the repository;
// classification tests use a stand-in file so they do not depend on local research data.
const CHECKPOINT = /research_rl[\\/]artifacts[\\/].*(model-final\.zip|candidate-value-model\.pt)$/;
function withRegisteredCheckpoints() {
  const exists = fs.existsSync, read = fs.readFileSync;
  jest.spyOn(fs, 'existsSync').mockImplementation(path => CHECKPOINT.test(String(path)) || exists(path));
  jest.spyOn(fs, 'readFileSync').mockImplementation(((path: fs.PathOrFileDescriptor, ...rest: unknown[]) => CHECKPOINT.test(String(path)) ? Buffer.from('checkpoint-fixture') : (read as (...args: unknown[]) => unknown)(path, ...rest)) as typeof fs.readFileSync);
}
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
    withRegisteredCheckpoints();
    jest.spyOn(InferenceWorker.prototype, 'start').mockRejectedValue(new Error("ModuleNotFoundError: No module named 'torch'"));
    const policies = await discoverPolicies();
    expect(policies.filter(p => p.trainingRequirement).every(p => !p.available && p.availability === 'Missing Runtime Dependency')).toBe(true);
    expect(policies.filter(p => !p.trainingRequirement).every(p => p.available)).toBe(true);
    expect(policies.every(p => p.researchOnly)).toBe(true);
    jest.restoreAllMocks();
  });
  it('does not load models on the initial nonblocking capability response', async () => {
    withRegisteredCheckpoints();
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
    withRegisteredCheckpoints();
    jest.spyOn(InferenceWorker.prototype, 'start').mockRejectedValue(new Error('Incompatible Schema: candidate normalization manifest'));
    const policies = await discoverPolicies();
    expect(policies.filter(p => p.trainingRequirement).every(p => !p.available && p.availability === 'Incompatible Schema')).toBe(true);
    jest.restoreAllMocks();
  });
  it('keeps research endpoints behind the existing simulator guard', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AiRoutingLabController)).toContain(SimulationEnabledGuard);
    expect(Reflect.getMetadata('permissions', AiRoutingLabController)).toEqual(['simulation.manage']);
  });
  // The recorded-report assertions live in lab.research-data.spec.ts (npm run test:research).
  it('reports research data that is not included in this distribution', () => {
    const exists = fs.existsSync;
    jest.spyOn(fs, 'existsSync').mockImplementation(path => /[\\/](docs|research_rl[\\/]artifacts[\\/].*\.json)$/.test(String(path)) ? false : exists(path));
    const history = researchHistory();
    expect(history.availability).toMatchObject({ status: 'NOT_INCLUDED', reports: 'NOT_INCLUDED' });
    expect(history.phases).toEqual([]);
    expect(history.artifacts.every(a => a.status === 'NOT_INCLUDED' && a.unavailable)).toBe(true);
    jest.restoreAllMocks();
  });
  it('distinguishes an unreadable research artifact from a missing one', () => {
    const exists = fs.existsSync, read = fs.readFileSync, broken = /confirmation-results\.json$/;
    jest.spyOn(fs, 'existsSync').mockImplementation(path => broken.test(String(path)) || exists(path));
    jest.spyOn(fs, 'readFileSync').mockImplementation(((path: fs.PathOrFileDescriptor, ...rest: unknown[]) => broken.test(String(path)) ? '{ not json' : (read as (...args: unknown[]) => unknown)(path, ...rest)) as typeof fs.readFileSync);
    const history = researchHistory();
    expect(history.availability.status).toBe('LOAD_FAILED');
    expect(history.artifacts.find(a => broken.test(a.source))).toMatchObject({ status: 'LOAD_FAILED', unavailable: true, error: 'INVALID_JSON' });
    jest.restoreAllMocks();
  });
  it('validates run lookup paths and input without launching jobs', async () => {
    const lab = new AiRoutingLabService();
    expect(() => lab.get('../../secret')).toThrow('Unknown research run');
    await expect(lab.start({ ...config, patientCount: 1001 })).rejects.toThrow();
  });
});
