# Proposed lifecycle state machines

**TECHNICAL DESIGN PROPOSED — OWNER APPROVAL REQUIRED.** These are specifications, not executed behavior. Existing active Visit WAITING/legacy IN_PROGRESS are retained. New explicit SUSPENDED/EXPIRED avoid overloading terminal Visit cancellation. See [schema alternatives](schema-design.md).

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> WAITING: workflow and pending work committed
  WAITING --> SUSPENDED: overdue WAITING assignment expires
  IN_PROGRESS --> SUSPENDED: legacy active Visit with overdue WAITING assignment
  SUSPENDED --> WAITING: explicit authorized resume
  WAITING --> COMPLETED: all steps resolved
  IN_PROGRESS --> COMPLETED: all steps resolved
  WAITING --> CANCELLED: eligible patient or staff
  IN_PROGRESS --> CANCELLED: eligible staff and no current exam
  SUSPENDED --> CANCELLED: eligible patient or staff
  COMPLETED --> [*]
  CANCELLED --> [*]
```

Visit IN_PROGRESS is an accepted legacy active value, not newly written by start. CREATED is transaction-internal; persisted orphan CREATED must be reconciled, not silently resumed. No outgoing terminal transition. Patient cancellation eligibility is historical, independent of the active Visit label.

```mermaid
stateDiagram-v2
  [*] --> LOCKED
  LOCKED --> READY: all prerequisites COMPLETED or SKIPPED
  READY --> ASSIGNED: existing routing
  ASSIGNED --> READY: assignment expires and Visit suspends
  ASSIGNED --> CHECKED_IN: valid initial scan
  CHECKED_IN --> IN_PROGRESS: authorized doctor start
  IN_PROGRESS --> COMPLETED: authorized doctor completion
  LOCKED --> SKIPPED: optional and active Visit
  READY --> SKIPPED: optional and active Visit
  LOCKED --> CANCELLED: eligible Visit cancellation
  READY --> CANCELLED: eligible Visit cancellation
  ASSIGNED --> CANCELLED: eligible Visit cancellation
  CHECKED_IN --> CANCELLED: eligible Visit cancellation
```

READY means dependencies permit this step, not that a suspended Visit may route. Existing completed/skipped steps and dependency edges are never rewritten. Reject add/skip during suspension (409), pending explicit future editing policy. Inconsistent suspension with IN_PROGRESS is an integrity conflict, not a cleanup opportunity.

```mermaid
stateDiagram-v2
  [*] --> WAITING: route creates assignment and QR
  WAITING --> CHECKED_IN: locked time before deadline
  WAITING --> EXPIRED: locked time at or after deadline
  WAITING --> CANCELLED: eligible Visit cancellation
  CHECKED_IN --> IN_PROGRESS: doctor start
  CHECKED_IN --> CANCELLED: eligible Visit cancellation
  IN_PROGRESS --> COMPLETED: doctor completion
  EXPIRED --> [*]
  CANCELLED --> [*]
  COMPLETED --> [*]
```

Resume creates a separate assignment; never EXPIRED→WAITING. No production IN_PROGRESS→CANCELLED edge. Historical synthetic legacy cancellation retains its separately versioned behavior.

```mermaid
stateDiagram-v2
  [*] --> Unused: new random assignment token
  Unused --> Used: initial check-in consumes
  Unused --> TimeExpired: token expiresAt less than clock
  Used --> TimeExpired: same token security rule
  Unused --> Deleted: expiration or cancellation revokes
  Used --> Deleted: cancellation or fixture cleanup
  TimeExpired --> Deleted: expiration or cancellation
```

Token states are derived, not new enums. Time equality retains Phase 1A token validity; initial scan also requires strict assignment deadline. A used valid token after deadline can replay CHECKED_IN/IN_PROGRESS, never authorize another assignment. No QR-regeneration endpoint is introduced.

```mermaid
stateDiagram-v2
  [*] --> PENDING: READY work in owning business transaction
  PENDING --> FAILED: attempted routing fails
  FAILED --> FAILED: eligible retry fails below limit
  PENDING --> Deleted: routing succeeds or Visit suspends/cancels/completes
  FAILED --> Deleted: routing succeeds or Visit suspends/cancels/completes
  FAILED --> PENDING: authorized exhausted-work recovery
  PROCESSING --> PENDING: legacy reconciliation under Visit ownership
  Deleted --> PENDING: explicit resume of eligible READY work
```

Exhausted is derived FAILED with retryCount at limit, not a new enum. PROCESSING is retained for compatibility but not newly persisted: Visit locks serialize short attempts. Deleted is conceptual absence, not enum. [Recovery design](routing-recovery-design.md) defines generation-safe failure recording.

## Transition contract

All rows inherit: current-state checks after canonical ownership; conditional expected-state writes; at most three recognized contention attempts with full rereads; permanent auth/business failures do not retry; precommit error rolls back all business/audit writes; postcommit notifications best effort, no duplicate success audit on replay. Exact actor checks are in [security](security-and-audit-design.md).

| Transition | Trigger / authorized actor / preconditions | Atomic writes / locks / audit | Events and failure outcome |
|---|---|---|---|
| Create active workflow | Existing patient/create; valid flow | Existing create transaction; READY rows + queue + WAITING; synthetic Run lock retained | Existing ready event after commit; durable queue survives event loss. No new create idempotency promise. |
| READY→ASSIGNED + new WAITING assignment | Existing routing/system; active Visit, no active assignment, eligible step/room | Visit→selected Room→eligibility records; claim step, create assignment/deadline/token, delete selected queue row | Existing decision/visit updates; no eligible room yields durable failed work, not partial assignment. |
| WAITING→CHECKED_IN | Authorized device; same room, current token, strict deadline | Existing full check-in lock set, consume/status/queue/CheckInLog | Existing response/events; late initial scan 409 with no state mutation, scheduler later expires. |
| CHECKED_IN→IN_PROGRESS | Existing authorized doctor, current duty/idle runtime | Existing Visit/Room/User/runtime/step/assignment/queue; assignment.startedAt persisted | Existing response; duplicate/conflicting start 409. |
| IN_PROGRESS→COMPLETED | Existing authorized doctor | Existing locks; correct queue/runtime release, dependency queue/possible Visit completion | Completion success independent of routing outcome only after O17 approval; existing rejection behavior until implemented. |
| WAITING→EXPIRED, Visit→SUSPENDED, step→READY | Expiration worker; production scope, deadline reached, only valid waiting active assignment | Visit→Room→runtime/step/assignment/token/queue; expire, delete token, remove all Visit routing rows, set suspendedAt and increment lifecycleVersion; one combined expiration/suspension ActivityLog | No ready event; visit update only, workload update signal as needed; duplicate expiration no-op/no repeated audit. |
| SUSPENDED→WAITING | Owning patient or authorized scoped nurse; matching suspension version, no active assignment | Visit ownership; preserve READY/LOCKED/complete/skip graph; reconcile pending READY work, clear suspendedAt, increment version; one resume audit | Separate routing dispatch; 200 applied/current-state replay, durable pending if routing delayed. No assignment replacement. |
| Active/SUSPENDED→CANCELLED | Patient never-started or staff no-current-IN_PROGRESS | Visit→all affected sorted Rooms→staff User where applicable→runtime/children; preserve completed/skipped, cancel remaining steps/active assignments, delete tokens/queues/routing; matching runtime only; cancelledAt/version; one audit | No ready event; 200; in-service conflict 409; cancelled replay no mutation, terminal completed rejects. |
| Optional LOCKED/READY→SKIPPED / ad-hoc addition | Existing workflow permission, active Visit | Existing Visit lock and resolver; add explicit suspended/terminal exclusion | Existing event/dependency semantics, no editing suspended workflow. |
| Routing retry/reset | System automatic attempt or authorized operator reset | Visit ownership; expected queue generation and READY state; counters/schedule or reset and audit | No routing past suspension/terminal or exhaustion; operator response says accepted/pending, not assigned. |

No transition deletes clinical assignment history, changes completed examinations, clears unrelated runtime or introduces FIFO.
