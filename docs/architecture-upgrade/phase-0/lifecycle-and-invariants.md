# Lifecycle, schema and concurrency baseline

Unless stated otherwise, entries are **VERIFIED (source/schema inspection)**, not a database execution. Paths below are relative to `Backend/src/modules/`; complete schema extracts and line anchors are in [source inventory](verification/source-inventory.md). Actual migration application/isolation is **UNKNOWN**.

## State machines actually implemented

```mermaid
stateDiagram-v2
  state Visit {
    [*] --> CREATED: visits.create transaction
    CREATED --> WAITING: workflow copied and initial READY queued
    WAITING --> COMPLETED: all steps COMPLETED or SKIPPED
    WAITING --> CANCELLED: cancelNoShow
  }
```

`VisitStatus.IN_PROGRESS` exists in the enum, but doctor start changes the assignment and step only. No production writer of Visit IN_PROGRESS was found. The Visit may remain WAITING while care proceeds; do not infer its state from enum names alone.

```mermaid
stateDiagram-v2
  state VisitStep {
    [*] --> LOCKED: copy workflow
    LOCKED --> READY: all prerequisites resolved
    [*] --> READY: eligible ad-hoc step
    READY --> ASSIGNED: routing conditional claim
    ASSIGNED --> CHECKED_IN: scanner check-in
    CHECKED_IN --> IN_PROGRESS: doctor start
    IN_PROGRESS --> COMPLETED: doctor complete
    LOCKED --> SKIPPED: optional step only
    READY --> SKIPPED: optional step only
    LOCKED --> CANCELLED: no-show visit cancellation
    READY --> CANCELLED: no-show visit cancellation
    ASSIGNED --> CANCELLED: no-show visit cancellation
    CHECKED_IN --> CANCELLED: no-show cleanup
    IN_PROGRESS --> CANCELLED: no-show cleanup
  }
```

Cleanup includes every nonterminal step, although one-active-assignment intent normally means no sibling is being served when a WAITING no-show triggers it. These edges describe code capability, not permission for arbitrary clinical cancellation.

```mermaid
stateDiagram-v2
  state VisitAssignment {
    [*] --> WAITING: route
    WAITING --> CHECKED_IN: check-in
    CHECKED_IN --> IN_PROGRESS: start
    IN_PROGRESS --> COMPLETED: complete
    WAITING --> CANCELLED: no-show
    CHECKED_IN --> CANCELLED: visit-wide no-show cleanup
    IN_PROGRESS --> CANCELLED: visit-wide no-show cleanup
  }
```

```mermaid
stateDiagram-v2
  state VisitToken {
    [*] --> Unused: assignment creation
    Unused --> Used: markUsed
    Unused --> Expired: time exceeds expiresAt
    Used --> Deleted: no-show cleanup or FK cascade
    Unused --> Deleted: no-show cleanup or FK cascade
    Expired --> Deleted: no-show cleanup or FK cascade
  }
```

Expiry is derived from time, not a persisted status transition or scheduled cleanup. Used tokens can remain stored after completion. No automatic token refresh is implemented in the inspected lifecycle.

```mermaid
stateDiagram-v2
  state RoomQueueEntry {
    [*] --> Enqueued: check-in commits
    Enqueued --> Enqueued: admin changes Float position and source
    Enqueued --> InServiceRetained: doctor start
    InServiceRetained --> [*]: completion deletes by assignment
    Enqueued --> [*]: no-show cleanup
  }
  state RoomRuntime {
    [*] --> Idle: room creation or ensureExists
    Idle --> Occupied: version CAS claims assignment
    Occupied --> Idle: completion CAS
    Occupied --> Idle: no-show cleanup increments version
  }
```

Queue entries and RoomRuntime have no enum state. These are derived states. Queue membership includes the in-service assignment until completion.

## Transition matrix

All transaction calls below use the shared `PrismaService.transaction` wrapper (`Backend/src/prisma/prisma.service.ts:26`), which forwards to `$transaction(fn)` without explicit isolation/options. Events are emitted after commit. Business exceptions do not imply rollback of already committed follow-up operations.

| Trigger / service | Preconditions | Transaction mutations | Events, failure and retry | Existing tests |
|---|---|---|---|---|
| Patient session/Firebase or OTP → `POST /visits`, `VisitsService.create` | Patient JWT; flow exists and nonempty | Visit CREATED, copy steps/dependencies, READY roots + RoutingQueue, Visit WAITING/startedAt | step-ready per root and visit-updated; transaction rolls back failures; no create idempotency key; retry can create a second Visit | `visits.service.spec.ts` |
| step-ready / cron / `POST /routing/process-now`, RoutingEngine | Visit nonterminal, zero active assignment, READY step, eligible room | Visit row lock; conditional step claim; WAITING assignment + token; delete selected routing entry | decision record best effort, visit-updated; already claimed is no-op; generic errors logged; queue retries bounded for no-room failures | `routing-engine.service.spec.ts`, strategy and rooms specs |
| `POST /check-in`, CheckInService | Device guard; token exists/unused/unexpired; assigned room; WAITING assignment, ASSIGNED step, all read before tx | Lock room row; token usedAt; assignment/step CHECKED_IN; max+1 queue entry; success CheckInLog | heartbeat after commit, then visit/room events; validation logs failures except missing token; repeat used QR is 409, not successful replay | existing check-in spec and new `check-in.phase0.spec.ts` |
| `POST /doctor/duty-assignments/:id/confirm-room` | Own shift, started/not ended | Confirm timestamp (single repository update) | No queue/visit event; repeated confirmation returns current row | doctor spec |
| `POST /doctor/visit-assignments/:id/start`, DoctorService | CHECKED_IN snapshot; doctor confirmed on room; runtime ensured outside tx | CAS runtime version; assignment IN_PROGRESS/startedAt/doctorId; step IN_PROGRESS | visit-updated only; max 3 retries on CAS conflict; no requirement that assignment is first queue entry | doctor spec |
| `POST /doctor/visit-assignments/:id/complete` | IN_PROGRESS snapshot; doctor on duty | Assignment/step COMPLETED; delete queue by assignment; CAS release if correct current assignment; dependency resolution and possible Visit COMPLETED | step-ready for newly ready or fallback completed step; visit/room updated; max 3 CAS retries; status validation not repeated conditionally inside tx | doctor/visits specs |
| `POST /visits/:id/steps`, VisitsService.addAdHocStep | `visits.steps.manage`; nonterminal visit, valid room type/dependencies | Add step READY or LOCKED and edges; enqueue if READY | ready/visit events after commit; validation before tx; no automatic retry | partial coverage; concurrency missing |
| `POST /visits/:id/steps/:stepId/skip` | Optional LOCKED/READY snapshot | SKIPPED; delete routing entry; resolve dependencies/completion | ready/visit events; no conditional status write vs routing | dependency tests, race missing |
| `cancelNoShow(visitId, stepId)` | Internal method; triggering step has WAITING assignment | Delete all active queues/tokens, clear runtime and increment versions; cancel assignments, nonterminal steps and Visit; delete routing entries | visit/room events; false if no WAITING trigger; no production API/job found, simulator invokes it | check-in no-show spec |
| `POST /admin/queue/:id/move-to-front` or `/move-after/:targetId` | `queue.manage`; source not in-progress/terminal; target same room | **No shared transaction/room lock**; read min/neighbor then update Float position/source | ActivityLog awaited after update then room event; no retries/renormalization; uniqueness or audit failure can reject | admin-queue spec |

## Required invariants

| # | Invariant | Enforcement and remaining gap |
|---|---|---|
| 1 | At most one active assignment per Visit | Application Visit lock + active counts + conditional step claim. No database uniqueness across steps; other lifecycle writers lack common lock. VERIFIED mechanism, runtime race safety UNKNOWN. |
| 2 | Only eligible steps/rooms | READY filter + room query; dependency service establishes READY. No in-transaction revalidation of external staff/device changes after selection. |
| 3 | Check-in assigned room | Explicit assignment.roomId == current device.roomId check before transaction. Room rebinding race remains INFERRED. |
| 4 | Queue only after successful check-in | Queue insertion and successful log share status/token transaction. A failed HTTP response after commit can still have a valid queue. Direct simulator/fixture/database access is outside this service guarantee. |
| 5 | Repeated check-in cannot duplicate entry | Declared `RoomQueueEntry.visitAssignmentId @unique`; sequential repeat is 409. Concurrent stale request may hit unique conflict rather than idempotent success. |
| 6 | No conflicting room positions | Room row lock for check-in appends plus `@@unique([roomId, position])`. Existing unit harness simulates lock sequencing; not real MySQL proof. Reorder does not share lock. |
| 7 | Only one IN_PROGRESS per room | RoomRuntime PK(roomId) + version CAS for doctor start. No unique conditional constraint on assignment status; runtime and status consistency relies on all writers following protocol. |
| 8 | Completion removes correct entry | `deleteMany({visitAssignmentId})` inside completion transaction. |
| 9 | Completion unlocks eligible dependents | Graph resolver uses COMPLETED/SKIPPED and only transitions LOCKED steps; CANCELLED does not resolve prerequisites. |
| 10 | Next routing follows workflow | Completion event re-enters Visit-level global selection; independent READY siblings remain available; Visit completes only when all steps resolved. |
| 11 | Admin reorder preserves constraints | Same room and source status checked; DB uniqueness prevents duplicates but does not provide atomic reorder. Float midpoint can exhaust precision; no rebalance found. NOT established under concurrency. |
| 12 | Failed operations preserve state | Transaction body rollback protects grouped writes, but pre-transaction snapshots and post-commit heartbeat/audit/events violate blanket failure=unchanged assumption. NOT established globally. |

## Database constraints and indexes

VERIFIED (schema plus migration inspection; deployed DB UNKNOWN):

| Entity | Keys / references / deletion / indexes |
|---|---|
| Visit | UUID PK; required Patient and Flow FKs, optional simulation run cascade; indexes patientId, status, simulationRunId. No one-live-Visit-per-patient uniqueness. |
| VisitStep | Int PK; Visit cascade, optional FlowStep, required RoomType; indexes (visitId,status), (roomTypeId,status); dependency pair composite PK, both sides cascade. |
| VisitAssignment | Int PK; VisitStep cascade, Room, optional Doctor and reroutedFrom self-reference; indexes (roomId,status), (doctorId,status), visitStepId. No active assignment uniqueness. |
| VisitToken | UUID PK, unique token, unique assignment FK with cascade; expiresAt index. No conditional consume constraint. |
| Room | Int PK, unique roomNumber, required RoomType; indexes (roomTypeId,status), status, (roomTypeId,sortOrder). No building/floor/coordinate columns. |
| RoomRuntime | Room PK/FK cascade; nullable unique current assignment FK; Int version. A unique pointer is not a room/status consistency constraint. |
| RoomQueueEntry | Int PK; unique assignment FK cascade; Room cascade; unique (roomId, Float position), index (roomId,enqueuedAt). No FK enforces queue.roomId equals assignment.roomId. |
| CheckInLog | BigInt PK; required assignment cascade; nullable device FK, indexes assignment/device. Invalid unknown tokens cannot attach a log. Deleting assignments cascades history. |
| Device | UUID PK, unique code, room FK cascade, secret hash, status/tokenVersion/heartbeat; indexes roomId/status. Only QR_SCANNER enum type. |
| DoctorAssignment | Int PK, doctor/room cascade; indexes doctor/endTime, room/endTime, doctor/startTime/endTime. Shift overlaps are application validation, not exclusion constraints. |
| RoutingQueue | visitStepId PK/FK cascade; status index, retry count/timestamps. |

See `Backend/prisma/migrations/20260729074906_init/migration.sql`, `20260730025630_init/migration.sql` and later migrations for DDL; the generated schema appendix includes current declarations. Default optional relation behavior and actual historical DDL must be reconciled against a disposable migrated MySQL before relying on cascade behavior in deployment. No migration, reset, seed or drift query was executed.

## Concurrency scenarios and required tests

The mechanism descriptions are VERIFIED (source); predicted interleavings are **INFERRED**, not reproduced races.

| Scenario | Safeguard | Gap / required disposable-DB regression |
|---|---|---|
| Two requests, same assignment | Room serialization; unique queue assignment | Both can pass prechecks, unconditional markUsed/status writes; second should roll back on duplicate queue, but response is not stable replay. Barrier test before lock; assert one queue/log success and final state. |
| Different patients, same room | Check-in uses Room FOR UPDATE then max+1 | Test many connections, actual MySQL isolation, no unique conflicts/lost patients; simulated unit lock is insufficient. |
| Device and future patient channel | No patient check-in exists | Require both channels to call one atomic command with identical locks/conditional consume and audit identity; test simultaneous cross-channel replay. |
| Check-in vs cancellation | Individual transactions and FKs | No shared Visit/assignment lock; stale prechecks can proceed after cancellation. FK failures may roll back some interleavings; unconditional status writes remain unsafe. Test both commit orders, no resurrection/phantom queue. |
| Check-in vs reorder | DB unique room-position | Reorder bypasses room lock; min/neighbor reads race with append. Test move-after tail and move-to-front collisions, rollback/audit consistency. |
| Check-in vs doctor start | Start requires CHECKED_IN, runtime CAS | A precommit read rejects; retry after commit can start. Test visibility and stale status vs another mutator, one runtime owner. |
| Completion vs routing | Completion atomically resolves; routing Visit lock | Completion does not hold same Visit lock; asynchronous routes can see active old state and no-op, cron recovers queued READY. Test duplicate completion, sibling READY, event loss and cancellation interleavings. |
| Commit then response lost | Durable queue/status rows | Repeat QR returns 409; heartbeat/log/event failures can obscure success. Test stable recovery read and a future idempotent result contract; new mock test captures heartbeat failure. |

Additional INFERRED risk: skip vs routing and ad-hoc addition vs completion can race because validation happens before mutation without the same Visit lock. Doctor start does not enforce queue-head FIFO: staff can select any checked-in assignment. Do not claim FIFO service as a database invariant.
