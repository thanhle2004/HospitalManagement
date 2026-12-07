import { createHash } from 'node:crypto';
import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { ResearchEpisodeController, ResearchEpisodeSnapshotV1 } from './research-episode.controller';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';

function continueWithSystem(snapshot: ResearchEpisodeSnapshotV1) {
  const controller = new ResearchEpisodeController(); const policy = new SystemCompatibilityPolicy(); const trajectory = [];
  controller.restore(snapshot);
  while (!controller.isTerminated()) {
    const observation = controller.getObservation()!; const valid = controller.getValidActions(); const mask = controller.getActionMask();
    const decision = policy.decide(observation, valid); const result = controller.step(decision.action);
    trajectory.push({ observation, valid, mask, decision, reward: result.reward, info: result.info });
  }
  const metrics = controller.getEpisodeMetrics();
  return { trajectory, metrics, hash: createHash('sha256').update(JSON.stringify({ trajectory, metrics })).digest('hex') };
}

describe('research-only episode snapshot replay', () => {
  it.each(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const)('has exact repeated and independent replay parity for %s', (workflow) => {
    for (const processingProfile of ['HOMOGENEOUS', 'HETEROGENEOUS'] as const) {
      const controller = new ResearchEpisodeController(); const policy = new SystemCompatibilityPolicy();
      controller.reset({ patientCount: 10, workflow, processingProfile }, 440101);
      const early = controller.snapshot();
      for (let index = 0; index < 13 && !controller.isTerminated(); index++) {
        controller.step(policy.decide(controller.getObservation()!, controller.getValidActions()).action);
      }
      const middle = controller.snapshot();
      for (const snapshot of [early, middle]) {
        const first = continueWithSystem(snapshot); const second = continueWithSystem(snapshot); const third = continueWithSystem(structuredClone(snapshot));
        expect(second).toEqual(first); expect(third).toEqual(first); expect(first.hash).toHaveLength(64);
      }
    }
  });

  it('preserves pending decisions, queue timestamps, active services, event ordering, rewards, and DAG state', () => {
    const scenario = generateBenchmarkScenario({ patientCount: 6, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS', seed: 440102 });
    scenario.patients[1].arrivalTimeMs = 0;
    const controller = new ResearchEpisodeController(); const policy = new SystemCompatibilityPolicy(); controller.resetScenario(scenario);
    controller.step(policy.decide(controller.getObservation()!, controller.getValidActions()).action);
    controller.step(policy.decide(controller.getObservation()!, controller.getValidActions()).action);
    const snapshot = controller.snapshot();
    expect(snapshot.pendingPatientId).not.toBeNull();
    expect(snapshot.rooms.some((room) => room.active || room.queue.length)).toBe(true);
    expect(snapshot.patients.some((patient) => patient.steps.some((step) => step.state.status === 'LOCKED'))).toBe(true);
    expect(continueWithSystem(snapshot)).toEqual(continueWithSystem(snapshot));
  });

  it('rejects incompatible and incomplete snapshots without aliasing restored branches', () => {
    const controller = new ResearchEpisodeController(); controller.reset({ patientCount: 3, workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS' }, 440103);
    const snapshot = controller.snapshot(); const left = new ResearchEpisodeController(); const right = new ResearchEpisodeController();
    left.restore(snapshot); right.restore(snapshot); left.step(left.getValidActions().actions[0]);
    expect(right.snapshot()).toEqual(snapshot);
    expect(() => right.restore({ ...snapshot, schemaVersion: 2 } as unknown as ResearchEpisodeSnapshotV1)).toThrow('Unsupported');
    expect(() => right.restore({ ...snapshot, rooms: [] })).toThrow('Corrupted');
  });
});
