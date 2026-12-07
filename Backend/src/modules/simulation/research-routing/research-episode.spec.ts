import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { runBenchmarkScenario, runBenchmarkScenarioWithResearchPolicy } from '../benchmark/benchmark-runner';
import { encodeObservation, ENCODED_OBSERVATION_SIZE } from './observation-encoder';
import { RandomValidPolicy } from './random-valid.policy';
import { buildActionCatalog, MAX_RESEARCH_ACTIONS } from './action-mask';
import { ResearchEpisodeController } from './research-episode.controller';

describe('research episode controller', () => {
  const config = { patientCount: 4, workflow: 'PARTIAL' as const, processingProfile: 'HETEROGENEOUS' as const };

  it('resets deterministically with stable finite encoding and action mapping', () => {
    const controller = new ResearchEpisodeController();
    const first = controller.reset(config, 42); const firstMask = controller.getActionMask();
    const second = controller.reset(config, 42); const secondMask = controller.getActionMask();
    expect(second).toEqual(first); expect(secondMask).toEqual(firstMask);
    const encoded = encodeObservation(second);
    expect(encoded).toHaveLength(ENCODED_OBSERVATION_SIZE);
    expect(encoded.every(Number.isFinite)).toBe(true);
    expect(firstMask.mask.reduce((sum, value) => sum + value, 0)).toBe(controller.getValidActions().actions.length);
  });

  it('pauses for multiple decisions at the same timestamp before starting rooms', () => {
    const scenario = generateBenchmarkScenario({ ...config, patientCount: 2, seed: 1 });
    scenario.patients[1].arrivalTimeMs = 0;
    const controller = new ResearchEpisodeController(); controller.resetScenario(scenario);
    const firstTime = controller.getObservation()!.decisionTimeMs;
    controller.step(controller.getValidActions().actions[0]);
    expect(controller.getObservation()!.patientId).toBe('P002');
    expect(controller.getObservation()!.decisionTimeMs).toBe(firstTime);
  });

  it('rejects invalid actions and detects a no-room deadlock', () => {
    const controller = new ResearchEpisodeController(); controller.reset(config, 1);
    expect(() => controller.step({ visitStepId: 'NOPE', roomId: 'NOPE' })).toThrow('Invalid routing action');
    const broken = generateBenchmarkScenario({ ...config, seed: 1 }); broken.rooms = [];
    expect(() => controller.resetScenario(broken)).toThrow('deadlock');
  });

  it('accounts queue waiting once and terminates complete episodes', () => {
    const controller = new ResearchEpisodeController(); controller.reset({ patientCount: 3, workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS' }, 2);
    let reward = 0; while (!controller.isTerminated()) reward += controller.step(controller.getValidActions().actions[0]).reward;
    const metrics = controller.getEpisodeMetrics();
    expect(metrics.metrics.completedPatientCount).toBe(3); expect(reward).toBeLessThanOrEqual(0);
    expect(metrics.events.filter((event) => event.type === 'PATIENT_COMPLETED')).toHaveLength(3);
  });

  it.each(['HOMOGENEOUS', 'HETEROGENEOUS'] as const)('runs seeded random valid episodes for %s workflows', (processingProfile) => {
    for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) {
      for (const seed of [11, 12, 13]) {
        const scenario = generateBenchmarkScenario({ patientCount: 8, workflow, processingProfile, seed });
        const result = runBenchmarkScenarioWithResearchPolicy(scenario, new RandomValidPolicy(seed));
        expect(result.metrics.completedPatientCount).toBe(8);
      }
    }
  });

  it('preserves exact SYSTEM output after controller extraction', () => {
    const scenario = generateBenchmarkScenario({ patientCount: 20, workflow: 'INDEPENDENT', processingProfile: 'HETEROGENEOUS', seed: 20261001 });
    expect(runBenchmarkScenarioWithResearchPolicy(scenario)).toEqual(runBenchmarkScenario(scenario, 'SYSTEM'));
  });

  it('fails explicitly when the scenario action catalog overflows', () => {
    const scenario = generateBenchmarkScenario({ patientCount: 1, workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS', seed: 1 });
    scenario.steps = Array.from({ length: MAX_RESEARCH_ACTIONS + 1 }, (_, index) => ({ id: `S${index}`, dependencies: [], expectedAverageProcessTimeSeconds: 1, rooms: [`R${index}`] }));
    scenario.rooms = scenario.steps.map((step, index) => ({ id: step.rooms[0], serviceId: step.id, sortOrder: index, expectedAverageProcessTimeSeconds: 1 }));
    expect(() => buildActionCatalog(scenario)).toThrow('exceeds maximum');
  });
});
