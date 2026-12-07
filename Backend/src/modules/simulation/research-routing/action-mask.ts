import { BenchmarkScenario } from '../benchmark/benchmark.types';
import { RoutingAction, ValidActionSet } from './research-routing.types';

export const MAX_RESEARCH_ACTIONS = 4096;

export interface ActionMask { catalog: readonly RoutingAction[]; mask: readonly number[]; }

export function buildActionCatalog(scenario: BenchmarkScenario): readonly RoutingAction[] {
  const steps = [...scenario.steps].sort((a, b) => scenario.steps.indexOf(a) - scenario.steps.indexOf(b) || a.id.localeCompare(b.id));
  const rooms = [...scenario.rooms].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  const catalog = steps.flatMap((step) => rooms.filter((room) => room.serviceId === step.id).map((room) => ({ visitStepId: step.id, roomId: room.id })));
  if (catalog.length > MAX_RESEARCH_ACTIONS) throw new Error(`Research action space ${catalog.length} exceeds maximum ${MAX_RESEARCH_ACTIONS}`);
  return catalog;
}

export function buildActionMask(catalog: readonly RoutingAction[], valid: ValidActionSet): ActionMask {
  const keys = new Set(valid.actions.map((action) => `${action.visitStepId}\u0000${action.roomId}`));
  return { catalog, mask: catalog.map((action) => keys.has(`${action.visitStepId}\u0000${action.roomId}`) ? 1 : 0) };
}
