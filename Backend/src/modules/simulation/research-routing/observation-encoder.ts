import { RoutingObservation } from './research-routing.types';

export const OBSERVATION_SCHEMA_VERSION = 1;
export const MAX_OBSERVATION_STEPS = 32;
export const MAX_OBSERVATION_ROOMS = 128;
export const STEP_FEATURES = 7;
export const ROOM_FEATURES = 8;
export const ENCODED_OBSERVATION_SIZE = 1 + MAX_OBSERVATION_STEPS * STEP_FEATURES + MAX_OBSERVATION_ROOMS * ROOM_FEATURES;

const statusValue = { LOCKED: 0, READY: 1, QUEUED: 2, IN_SERVICE: 3, COMPLETED: 4 } as const;

/** Fixed float vector. Unused rows are zero padded; the first feature in each row is a presence mask. */
export function encodeObservation(observation: RoutingObservation): number[] {
  if (observation.steps.length > MAX_OBSERVATION_STEPS) throw new Error('Observation step capacity exceeded');
  if (observation.rooms.length > MAX_OBSERVATION_ROOMS) throw new Error('Observation room capacity exceeded');
  const result = new Array<number>(ENCODED_OBSERVATION_SIZE).fill(0);
  result[0] = observation.decisionTimeMs / 1000;
  observation.steps.forEach((step, index) => {
    const offset = 1 + index * STEP_FEATURES;
    result.splice(offset, STEP_FEATURES, 1, step.displayOrder, statusValue[step.status], step.status === 'READY' ? 1 : 0, step.dependencyVisitStepIds.length, step.expectedAverageProcessTimeSeconds, step.strategyVisitStepId);
  });
  const roomBase = 1 + MAX_OBSERVATION_STEPS * STEP_FEATURES;
  observation.rooms.forEach((room, index) => {
    const offset = roomBase + index * ROOM_FEATURES;
    const step = observation.steps.find((item) => item.visitStepId === room.serviceVisitStepId);
    const expected = step?.expectedAverageProcessTimeSeconds ?? 0;
    result.splice(offset, ROOM_FEATURES, 1, room.sortOrder, room.isAvailable ? 1 : 0, room.capacity, room.inServiceCount, room.waitingCount, (room.inServiceCount + room.waitingCount) * expected, expected);
  });
  if (result.some((value) => !Number.isFinite(value))) throw new Error('Encoded observation contains a non-finite value');
  return result;
}
