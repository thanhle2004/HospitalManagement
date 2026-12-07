import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import { applyResearchScenarioVariant } from './research-scenario-variant';

describe('research scenario variants', () => {
  const source = () => generateBenchmarkScenario({ patientCount: 4, workflow: 'PARTIAL', processingProfile: 'HETEROGENEOUS', seed: 33010001 });

  it('changes room allocation without mutating the baseline scenario', () => {
    const baseline = source();
    const changed = applyResearchScenarioVariant(baseline, { id: 'rooms', serviceRoomCounts: { SERVICE_A: 1, SERVICE_B: 3 } });
    expect(baseline.rooms).toHaveLength(10);
    expect(changed.steps.find((step) => step.id === 'SERVICE_A')?.rooms).toHaveLength(1);
    expect(changed.steps.find((step) => step.id === 'SERVICE_B')?.rooms).toHaveLength(3);
    expect(changed.rooms).toHaveLength(10);
  });

  it('deterministically scales expected and materialized durations and arrivals', () => {
    const baseline = source();
    const variant = { id: 'duration-load', durationMultipliers: { SERVICE_A: 1.5 }, arrivalIntervalMs: 20_000 };
    const first = applyResearchScenarioVariant(baseline, variant);
    const second = applyResearchScenarioVariant(source(), variant);
    expect(first).toEqual(second);
    expect(first.steps[0].expectedAverageProcessTimeSeconds).toBe(baseline.steps[0].expectedAverageProcessTimeSeconds * 1.5);
    expect(first.patients[0].serviceDurationsMs.SERVICE_A).toBe(Math.round(baseline.patients[0].serviceDurationsMs.SERVICE_A * 1.5));
    expect(first.patients[1].arrivalTimeMs).toBe(20_000);
  });

  it('rejects impossible zero-room variants', () => {
    expect(() => applyResearchScenarioVariant(source(), { id: 'invalid', roomsPerService: 0 })).toThrow('Invalid room count');
  });
});
