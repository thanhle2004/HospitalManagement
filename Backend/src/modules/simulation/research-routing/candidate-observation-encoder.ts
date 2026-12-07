import { RoutingAction, RoutingObservation } from './research-routing.types';

export const CANDIDATE_OBSERVATION_SCHEMA_VERSION = 2;
export const GLOBAL_FEATURES_V2 = 8;
export const CANDIDATE_FEATURES_V2 = 12;

export interface CandidateObservationV2 {
  schemaVersion: 2;
  global: number[];
  candidates: number[][];
  presenceMask: number[];
  validMask: number[];
}

/**
 * Candidate rows are exactly aligned with the immutable episode action catalog.
 * Only decision-time state is encoded; raw identifiers and materialized durations
 * are deliberately excluded.
 */
export function encodeCandidateObservation(
  observation: RoutingObservation,
  catalog: readonly RoutingAction[],
  validMask: readonly number[],
): CandidateObservationV2 {
  if (catalog.length !== validMask.length) throw new Error('Candidate catalog and valid mask are misaligned');
  const steps = new Map(observation.steps.map((step) => [step.visitStepId, step]));
  const rooms = new Map(observation.rooms.map((room) => [room.roomId, room]));
  const readyCount = observation.steps.filter((step) => step.status === 'READY').length;
  const completedCount = observation.steps.filter((step) => step.status === 'COMPLETED').length;
  const progress = observation.steps.length ? completedCount / observation.steps.length : 0;
  const global = [
    observation.decisionTimeMs / 20_000_000,
    observation.hasActiveAssignment ? 1 : 0,
    readyCount / Math.max(1, observation.steps.length),
    completedCount / Math.max(1, observation.steps.length),
    observation.steps.filter((step) => step.status === 'LOCKED').length / Math.max(1, observation.steps.length),
    observation.steps.filter((step) => step.status === 'QUEUED').length / Math.max(1, observation.steps.length),
    observation.steps.filter((step) => step.status === 'IN_SERVICE').length / Math.max(1, observation.steps.length),
    observation.rooms.length / 128,
  ];
  const candidates = catalog.map((action, index) => {
    const step = steps.get(action.visitStepId);
    const room = rooms.get(action.roomId);
    if (!step || !room) throw new Error(`Candidate references missing observation state: ${action.visitStepId}/${action.roomId}`);
    const workloadSeconds = (room.inServiceCount + room.waitingCount) * step.expectedAverageProcessTimeSeconds;
    const estimatedWaitingSeconds = workloadSeconds / Math.max(1, room.capacity);
    const dependencyProgress = step.dependencyVisitStepIds.length
      ? step.dependencyVisitStepIds.filter((id) => steps.get(id)?.status === 'COMPLETED').length / step.dependencyVisitStepIds.length
      : 1;
    return [
      estimatedWaitingSeconds / 90_000,
      room.waitingCount / 100,
      workloadSeconds / 90_000,
      step.expectedAverageProcessTimeSeconds / 900,
      room.inServiceCount / Math.max(1, room.capacity),
      room.capacity / 4,
      step.displayOrder / 32,
      readyCount / 32,
      progress,
      room.isAvailable ? 1 : 0,
      dependencyProgress,
      validMask[index] ?? 0,
    ];
  });
  const all = [...global, ...candidates.flat()];
  if (all.some((value) => !Number.isFinite(value))) throw new Error('Candidate observation contains a non-finite value');
  return { schemaVersion: 2, global, candidates, presenceMask: catalog.map(() => 1), validMask: [...validMask] };
}
