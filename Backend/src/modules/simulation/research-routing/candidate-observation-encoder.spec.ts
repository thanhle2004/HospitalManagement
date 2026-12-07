import { encodeCandidateObservation } from './candidate-observation-encoder';
import { RoutingObservation } from './research-routing.types';

const observation: RoutingObservation = {
  schemaVersion: 1,
  decisionTimeMs: 12_000,
  patientId: 'patient-a',
  hasActiveAssignment: false,
  steps: [
    { visitStepId: 'step-a', strategyVisitStepId: 1, displayOrder: 1, status: 'READY', dependencyVisitStepIds: [], expectedAverageProcessTimeSeconds: 60 },
    { visitStepId: 'step-b', strategyVisitStepId: 2, displayOrder: 2, status: 'LOCKED', dependencyVisitStepIds: ['step-a'], expectedAverageProcessTimeSeconds: 120 },
  ],
  rooms: [
    { roomId: 'room-a', strategyRoomId: 1, serviceVisitStepId: 'step-a', sortOrder: 1, isAvailable: true, capacity: 1, inServiceCount: 1, waitingCount: 2 },
    { roomId: 'room-b', strategyRoomId: 2, serviceVisitStepId: 'step-b', sortOrder: 2, isAvailable: true, capacity: 1, inServiceCount: 0, waitingCount: 0 },
  ],
};

describe('candidate observation encoder v2', () => {
  it('aligns each candidate row with the same physical catalog action', () => {
    const catalog = [{ visitStepId: 'step-a', roomId: 'room-a' }, { visitStepId: 'step-b', roomId: 'room-b' }];
    const encoded = encodeCandidateObservation(observation, catalog, [1, 0]);
    expect(encoded.schemaVersion).toBe(2);
    expect(encoded.candidates).toHaveLength(2);
    expect(encoded.candidates[0][1]).toBeCloseTo(0.02);
    expect(encoded.candidates[0][3]).toBeCloseTo(60 / 900);
    expect(encoded.candidates[0][11]).toBe(1);
    expect(encoded.candidates[1][11]).toBe(0);
    expect(encoded.presenceMask).toEqual([1, 1]);
    expect(encoded.validMask).toEqual([1, 0]);
  });

  it('rejects catalog/mask misalignment rather than truncating', () => {
    expect(() => encodeCandidateObservation(observation, [{ visitStepId: 'step-a', roomId: 'room-a' }], [])).toThrow('misaligned');
  });
});
