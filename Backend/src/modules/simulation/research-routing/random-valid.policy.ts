import { SeededRng } from '../engine/rng';
import { ResearchRoutingPolicy, RoutingDecisionResult, RoutingObservation, ValidActionSet } from './research-routing.types';

export class RandomValidPolicy implements ResearchRoutingPolicy {
  readonly name = 'RANDOM_VALID';
  private readonly rng: SeededRng;
  constructor(seed: number) { this.rng = new SeededRng(seed); }
  decide(_observation: RoutingObservation, validActions: ValidActionSet): RoutingDecisionResult {
    if (!validActions.actions.length) throw new Error('RandomValidPolicy received no valid actions');
    const index = Math.floor(this.rng.float('random-valid-action') * validActions.actions.length);
    return { action: validActions.actions[index], reason: 'SEEDED_RANDOM_VALID', policyName: this.name };
  }
}
