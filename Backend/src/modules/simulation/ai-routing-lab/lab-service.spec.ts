import { AiRoutingLabService } from './lab.service';
import * as childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { RUN_TIMEOUT_MS } from './lab-contract';
import * as registry from './policy-registry';

describe('Actual child-process terminal result delivery', () => {
  it('keeps verified unchanged checkpoints ready during TTL revalidation', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(0);
    const pending = { policyId: 'CANDIDATE_PPO', available: false, availability: 'Checking readiness', checkpointHash: 'same' };
    const verified = { ...pending, available: true, availability: 'Ready for Inference' };
    const discover = jest.spyOn(registry, 'discoverPolicies');
    discover.mockResolvedValueOnce([pending] as any).mockResolvedValueOnce([verified] as any);
    const lab = new AiRoutingLabService();
    try {
      await lab.policies(); await new Promise(resolve => setImmediate(resolve));
      expect((await lab.policies())[0].available).toBe(true);
      now.mockReturnValue(61_000);
      let finish: (value: any) => void = () => undefined;
      discover.mockResolvedValueOnce([pending] as any).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      expect((await lab.policies())[0]).toMatchObject({ available: true, readinessRefreshing: true });
      finish([verified]); await new Promise(resolve => setImmediate(resolve));
    } finally { lab.onModuleDestroy(); jest.restoreAllMocks(); }
  });
  it('retains complete results from repeated fast heuristic jobs', async () => {
    const lab = new AiRoutingLabService();
    jest.spyOn(lab, 'policies').mockResolvedValue([{ policyId: 'PROJECTED_WORKLOAD', available: true, trainingRequirement: false, checkpointId: null }] as any);
    try {
      for (let i = 0; i < 5; i++) {
        const accepted = await lab.start({ policyId: 'PROJECTED_WORKLOAD', patientCount: 4, seed: 90002081 + i, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS' });
        const deadline = Date.now() + 10_000;
        while (lab.get(accepted.id).status === 'RUNNING' && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
        expect(lab.get(accepted.id)).toMatchObject({ status: 'COMPLETED', result: { results: [{ policyId: 'SYSTEM' }, { policyId: 'PROJECTED_WORKLOAD' }] } });
      }
    } finally { lab.onModuleDestroy(); jest.restoreAllMocks(); }
  }, 60_000);
  it.each(['timeout', 'crash', 'inference exception'] as const)('persists an explicit failed state for %s without successful results', async mode => {
    jest.useFakeTimers();
    const child = Object.assign(new EventEmitter(), { stderr: new PassThrough(), send: jest.fn(), kill: jest.fn() });
    jest.spyOn(childProcess, 'fork').mockReturnValue(child as never);
    const lab = new AiRoutingLabService();
    jest.spyOn(lab, 'policies').mockResolvedValue([{ policyId: 'PROJECTED_WORKLOAD', available: true, trainingRequirement: false, checkpointId: null }] as any);
    try {
      const run = await lab.start({ policyId: 'PROJECTED_WORKLOAD', patientCount: 4, seed: 90002091, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS' });
      if (mode === 'timeout') jest.advanceTimersByTime(RUN_TIMEOUT_MS);
      else if (mode === 'crash') child.emit('close', 7);
      else child.emit('message', { error: 'Model inference exception; no fallback' });
      expect(lab.get(run.id)).toMatchObject({ status: 'FAILED', error: expect.any(String) });
      expect(lab.get(run.id).result).toBeUndefined(); expect(child.kill).toHaveBeenCalled();
    } finally { lab.onModuleDestroy(); jest.restoreAllMocks(); jest.useRealTimers(); }
  });
});
