import { MinEstimatedWaitingTimeStrategy } from '../../routing/strategies/min-estimated-waiting-time.strategy';
import { RoutingCandidate } from '../../routing/strategies/routing-strategy.interface';
import {
  ResearchRoutingPolicy,
  RoutingDecisionResult,
  RoutingObservation,
  ValidActionSet,
} from './research-routing.types';

/** Delegates selection and all tie-breaking to the production SYSTEM strategy. */
export class SystemCompatibilityPolicy implements ResearchRoutingPolicy {
  readonly name = 'SYSTEM_COMPATIBILITY';

  constructor(private readonly strategy = new MinEstimatedWaitingTimeStrategy()) {}

  decide(observation: RoutingObservation, validActions: ValidActionSet): RoutingDecisionResult {
    if (validActions.actions.length === 0) throw new Error('SYSTEM compatibility policy received no valid actions');

    const steps = new Map(observation.steps.map((step) => [step.visitStepId, step]));
    const rooms = new Map(observation.rooms.map((room) => [room.roomId, room]));
    const candidates: RoutingCandidate[] = validActions.actions.map((action) => {
      const step = steps.get(action.visitStepId)!;
      const room = rooms.get(action.roomId)!;
      return {
        visitStepId: step.strategyVisitStepId,
        visitStepDisplayOrder: step.displayOrder,
        room: { id: room.strategyRoomId, roomNumber: room.roomId, sortOrder: room.sortOrder },
        inServiceCount: room.inServiceCount,
        waitingCount: room.waitingCount,
        effectiveAverageProcessTimeSeconds: step.expectedAverageProcessTimeSeconds,
        estimatedWaitingSeconds:
          (room.inServiceCount + room.waitingCount) * step.expectedAverageProcessTimeSeconds,
      };
    });
    const legacyDecision = this.strategy.select(candidates);
    const selectedIndex = candidates.findIndex(
      (candidate) =>
        candidate.visitStepId === legacyDecision.selectedVisitStepId &&
        candidate.room.id === legacyDecision.selectedRoomId,
    );
    if (selectedIndex < 0) throw new Error('Production SYSTEM strategy selected an action outside the valid action set');
    return { action: validActions.actions[selectedIndex], reason: legacyDecision.reason, policyName: this.name };
  }
}
