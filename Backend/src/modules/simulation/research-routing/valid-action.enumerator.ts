import {
  RoutingAction,
  RoutingObservation,
  ValidActionSet,
} from './research-routing.types';

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Projects the benchmark's existing READY/compatibility/capacity constraints
 * into a stable action list. It does not mutate the observation or invent
 * scheduling rules.
 */
export function enumerateValidActions(observation: RoutingObservation): ValidActionSet {
  if (observation.hasActiveAssignment) return { actions: [] };

  const statusByStepId = new Map(observation.steps.map((step) => [step.visitStepId, step.status]));
  const readySteps = observation.steps
    .filter(
      (step) =>
        step.status === 'READY' &&
        step.dependencyVisitStepIds.every((dependencyId) => statusByStepId.get(dependencyId) === 'COMPLETED'),
    )
    .sort(
      (left, right) =>
        left.displayOrder - right.displayOrder || compareText(left.visitStepId, right.visitStepId),
    );

  const actions: RoutingAction[] = [];
  for (const step of readySteps) {
    const compatibleRooms = observation.rooms
      .filter(
        (room) =>
          room.serviceVisitStepId === step.visitStepId &&
          room.isAvailable &&
          room.capacity > 0 &&
          room.inServiceCount <= room.capacity,
      )
      .sort((left, right) => left.sortOrder - right.sortOrder || compareText(left.roomId, right.roomId));
    for (const room of compatibleRooms) actions.push({ visitStepId: step.visitStepId, roomId: room.roomId });
  }

  return { actions };
}
