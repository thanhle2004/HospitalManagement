export type ResearchStepStatus = 'LOCKED' | 'READY' | 'QUEUED' | 'IN_SERVICE' | 'COMPLETED';

export interface RoutingObservationStep {
  visitStepId: string;
  strategyVisitStepId: number;
  displayOrder: number;
  status: ResearchStepStatus;
  dependencyVisitStepIds: string[];
  expectedAverageProcessTimeSeconds: number;
}

export interface RoutingObservationRoom {
  roomId: string;
  strategyRoomId: number;
  serviceVisitStepId: string;
  sortOrder: number;
  isAvailable: boolean;
  capacity: number;
  inServiceCount: number;
  waitingCount: number;
}

/** A decision-time snapshot. It deliberately excludes materialized service durations. */
export interface RoutingObservation {
  schemaVersion: 1;
  decisionTimeMs: number;
  patientId: string;
  hasActiveAssignment: boolean;
  steps: readonly RoutingObservationStep[];
  rooms: readonly RoutingObservationRoom[];
}

/** Joint selection of one READY visit step and one compatible room. */
export interface RoutingAction {
  visitStepId: string;
  roomId: string;
}

export interface ValidActionSet {
  /** Canonical order: step display order/id, then room sort order/id. */
  actions: readonly RoutingAction[];
}

export interface RoutingDecisionResult {
  action: RoutingAction;
  reason: string;
  policyName: string;
}

export interface ResearchRoutingPolicy {
  readonly name: string;
  decide(observation: RoutingObservation, validActions: ValidActionSet): RoutingDecisionResult;
}
