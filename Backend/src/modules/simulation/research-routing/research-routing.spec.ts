import { generateBenchmarkScenario } from '../benchmark/benchmark-scenario.generator';
import {
  runBenchmarkScenario,
  runBenchmarkScenarioWithResearchPolicy,
} from '../benchmark/benchmark-runner';
import { ResearchRoutingPolicy, RoutingObservation } from './research-routing.types';
import { SystemCompatibilityPolicy } from './system-compatibility.policy';
import { enumerateValidActions } from './valid-action.enumerator';

function observation(overrides: Partial<RoutingObservation> = {}): RoutingObservation {
  return {
    schemaVersion: 1,
    decisionTimeMs: 100,
    patientId: 'P001',
    hasActiveAssignment: false,
    steps: [
      { visitStepId: 'B', strategyVisitStepId: 2, displayOrder: 2, status: 'READY', dependencyVisitStepIds: [], expectedAverageProcessTimeSeconds: 300 },
      { visitStepId: 'A', strategyVisitStepId: 1, displayOrder: 1, status: 'READY', dependencyVisitStepIds: [], expectedAverageProcessTimeSeconds: 300 },
    ],
    rooms: [
      { roomId: 'A-2', strategyRoomId: 2, serviceVisitStepId: 'A', sortOrder: 2, isAvailable: true, capacity: 1, inServiceCount: 0, waitingCount: 0 },
      { roomId: 'B-1', strategyRoomId: 3, serviceVisitStepId: 'B', sortOrder: 3, isAvailable: true, capacity: 1, inServiceCount: 0, waitingCount: 0 },
      { roomId: 'A-1', strategyRoomId: 1, serviceVisitStepId: 'A', sortOrder: 1, isAvailable: true, capacity: 1, inServiceCount: 0, waitingCount: 0 },
    ],
    ...overrides,
  };
}

describe('research routing action interface', () => {
  it('enumerates joint actions in deterministic step/room order', () => {
    expect(enumerateValidActions(observation()).actions).toEqual([
      { visitStepId: 'A', roomId: 'A-1' },
      { visitStepId: 'A', roomId: 'A-2' },
      { visitStepId: 'B', roomId: 'B-1' },
    ]);
  });

  it('enforces dependencies and READY semantics for sequential and partial workflows', () => {
    const sequential = observation({
      steps: [
        { visitStepId: 'A', strategyVisitStepId: 1, displayOrder: 1, status: 'IN_SERVICE', dependencyVisitStepIds: [], expectedAverageProcessTimeSeconds: 300 },
        { visitStepId: 'B', strategyVisitStepId: 2, displayOrder: 2, status: 'READY', dependencyVisitStepIds: ['A'], expectedAverageProcessTimeSeconds: 300 },
      ],
    });
    expect(enumerateValidActions(sequential).actions).toEqual([]);

    const partial = observation({
      steps: [
        { visitStepId: 'A', strategyVisitStepId: 1, displayOrder: 1, status: 'COMPLETED', dependencyVisitStepIds: [], expectedAverageProcessTimeSeconds: 300 },
        { visitStepId: 'B', strategyVisitStepId: 2, displayOrder: 2, status: 'READY', dependencyVisitStepIds: ['A'], expectedAverageProcessTimeSeconds: 300 },
      ],
    });
    expect(enumerateValidActions(partial).actions).toEqual([{ visitStepId: 'B', roomId: 'B-1' }]);
  });

  it('excludes incompatible and unavailable rooms without rejecting a busy room queue', () => {
    const input = observation({
      rooms: [
        { roomId: 'WRONG', strategyRoomId: 4, serviceVisitStepId: 'C', sortOrder: 4, isAvailable: true, capacity: 1, inServiceCount: 0, waitingCount: 0 },
        { roomId: 'OFFLINE', strategyRoomId: 5, serviceVisitStepId: 'A', sortOrder: 5, isAvailable: false, capacity: 1, inServiceCount: 0, waitingCount: 0 },
        { roomId: 'ZERO', strategyRoomId: 6, serviceVisitStepId: 'A', sortOrder: 6, isAvailable: true, capacity: 0, inServiceCount: 0, waitingCount: 0 },
        { roomId: 'BUSY', strategyRoomId: 7, serviceVisitStepId: 'A', sortOrder: 7, isAvailable: true, capacity: 1, inServiceCount: 1, waitingCount: 2 },
      ],
    });
    expect(enumerateValidActions(input).actions).toEqual([{ visitStepId: 'A', roomId: 'BUSY' }]);
  });

  it('returns no actions while the patient already has an assignment', () => {
    expect(enumerateValidActions(observation({ hasActiveAssignment: true })).actions).toEqual([]);
  });

  it('delegates equal-wait tie-breaking to production SYSTEM', () => {
    const input = observation();
    const actions = enumerateValidActions(input);
    expect(new SystemCompatibilityPolicy().decide(input, actions)).toMatchObject({
      action: { visitStepId: 'A', roomId: 'A-1' },
      reason: 'DETERMINISTIC_TIE_BREAK',
    });
  });

  it('does not expose future materialized service durations to a research policy', () => {
    const seen: RoutingObservation[] = [];
    const recorder: ResearchRoutingPolicy = {
      name: 'RECORDER',
      decide(input, validActions) {
        seen.push(input);
        return { action: validActions.actions[0], reason: 'FIRST', policyName: this.name };
      },
    };
    const scenario = generateBenchmarkScenario({ patientCount: 1, workflow: 'SEQUENTIAL', seed: 7, processingProfile: 'HETEROGENEOUS' });
    runBenchmarkScenarioWithResearchPolicy(scenario, recorder);
    expect(seen.length).toBeGreaterThan(0);
    for (const input of seen) {
      expect(JSON.stringify(input)).not.toContain('serviceDurationsMs');
      expect(JSON.stringify(input)).not.toContain('endsAtMs');
    }
  });

  it('rejects a conflicting assignment returned outside the valid action set', () => {
    const invalid: ResearchRoutingPolicy = {
      name: 'INVALID',
      decide() {
        return { action: { visitStepId: 'SERVICE_E', roomId: 'ROOM_E_1' }, reason: 'INVALID', policyName: this.name };
      },
    };
    const scenario = generateBenchmarkScenario({ patientCount: 1, workflow: 'SEQUENTIAL', seed: 7, processingProfile: 'HOMOGENEOUS' });
    expect(() => runBenchmarkScenarioWithResearchPolicy(scenario, invalid)).toThrow(
      'outside the valid action set',
    );
  });

  it.each(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const)(
    'matches legacy SYSTEM decisions, events, and metrics for paired %s seeds',
    (workflow) => {
      for (const seed of [20261001, 20261002, 20261003]) {
        const scenario = generateBenchmarkScenario({ patientCount: 12, workflow, seed, processingProfile: 'HETEROGENEOUS' });
        const legacy = runBenchmarkScenario(structuredClone(scenario), 'SYSTEM');
        const adapted = runBenchmarkScenarioWithResearchPolicy(structuredClone(scenario));
        expect(adapted.events).toEqual(legacy.events);
        expect(adapted.rooms).toEqual(legacy.rooms);
        expect(adapted.metrics).toEqual(legacy.metrics);
      }
    },
  );

  it('has exact adapter parity for the frozen 30 paired seeds and experiment matrix', () => {
    const seeds = Array.from({ length: 30 }, (_, index) => 20_261_001 + index);
    for (const processingProfile of ['HOMOGENEOUS', 'HETEROGENEOUS'] as const) {
      for (const workflow of ['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL'] as const) {
        for (const seed of seeds) {
          const scenario = generateBenchmarkScenario({ patientCount: 100, workflow, seed, processingProfile });
          const legacy = runBenchmarkScenario(structuredClone(scenario), 'SYSTEM');
          const adapted = runBenchmarkScenarioWithResearchPolicy(structuredClone(scenario));
          expect(adapted.events).toEqual(legacy.events);
          expect(adapted.rooms).toEqual(legacy.rooms);
          expect(adapted.metrics).toEqual(legacy.metrics);
        }
      }
    }
  });
});
