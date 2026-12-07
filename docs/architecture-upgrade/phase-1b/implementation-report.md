# Phase 1B implementation report

Implementation dates: 2026-11-25–26, Asia/Saigon. Existing Phase 0/1A reports and current source/schema were reviewed. The Phase 1B baseline includes completed Phase 1A and the pre-existing dirty checkout. No reset, stash, commit or push was performed.

## Confirmed root causes

- Reorder computed positions, wrote a queue row, then audited in independent operations. The actual old service with a mocked repository reproduced a changed queue followed by an audit-failure rejection (verification/baseline-race.log). This was a mock reproduction, not a pre-change MySQL race run.
- Doctor start/complete authorized and validated assignment state before their transactions. Runtime CAS did not protect the assignment/step state from stale writes or duplicate completion.
- No-show, skip and ad-hoc workflow mutation did not share routing's Visit lock. Concurrent completion/skip/routing could observe stale eligibility or advance the same workflow more than once.
- Routing serialized same-Visit calls but did not serialize selected-room eligibility against duty/scanner changes. Its RR snapshot could remain older than a later lock.
- Shift overlap validation, duty confirmation and scanner room reassignment were separate reads/writes. Synthetic fixture teardown was an indirect lifecycle writer and required coordination with in-flight actors.
- Noncritical events could throw after successful commit. Critical next-step routing and ordinary notifications had to remain distinct failure boundaries.

The pre-change writer matrix is [lifecycle-writer-inventory.md](lifecycle-writer-inventory.md). Database tests prove post-change outcomes; they are not presented as recordings of every inferred baseline race.

## Shared infrastructure

Backend/src/prisma/lifecycle-locks.ts supplies sorted parameterized locks, explicit graph/CAS contention, bounded full-operation retry, narrow unique-conflict classification and observable notification isolation. PrismaService.transaction accepts an optional local isolation level, without changing default isolation globally. [Protocol](shared-locking-protocol.md) records exact order and assumptions.

## Module changes

| Module | Final change and purpose |
|---|---|
| Check-in | Uses shared lock helper/classifier while retaining Phase 1A success/replay/token/API behavior. Existing no-show now discovers/revalidates affected rooms and locks Visit/Room/Runtime; preserves WAITING trigger and all existing cancellation cleanup predicates. Notifications cannot mask committed cancellation. |
| Admin queue | Adds Prisma transaction. Rechecks source/target after Room lock; computes existing min−1/midpoint/tail+1 ordering against current rows; updates position/source and ActivityLog atomically. Rejects nonrepresentable Float positions without mutation; no renumbering/FIFO/API version introduced. |
| Doctor | Locks Visit/Room/User/Runtime/step/assignment/queue before current authorization/lifecycle checks; conditionally claims statuses; CAS and queue/dependency changes stay atomic. Validates runtime owner and required queue state; rejects duplicates rather than repeating success. Keeps arbitrary eligible patient selection. |
| Doctor controller | Passes authenticated tokenVersion into mutating doctor methods (legacy version defaults to zero). Public URL/body/response shape unchanged. Internal simulation methods retain optional context. |
| Doctor assignments | Shift creation validates overlap under Room and User locks; confirmation/end/delete coordinate with the same Room lock and revalidate discovered identities. Existing overlap/time/confirmation rules unchanged. |
| Devices | Room reassignment locks old/new Rooms in sorted order before Device, then revalidates. Device status/secret/heartbeat remain single-row updates coordinated by row locks; no token format/lifetime change. |
| Visits | Skip and ad-hoc validation move inside Visit-owned transactions. Dependency resolver logic is unchanged. New synthetic Visit creation coordinates on SimulationRun; normal patient Visit creation semantics remain unchanged. Visit notifications are best effort; ready events remain business routing follow-up. |
| Routing | Retains Visit serialization and unchanged scoring/strategy. Selected Room and eligibility User/Device locks precede fresh selected-room validation and conditional persistence. Uses local READ COMMITTED and shared bounded retry. Resets per-attempt no-eligible bookkeeping to prevent stale failed-attempt decisions. |
| Simulation fixtures | Per-run coordination for provisioning; teardown rereads fixture identity and locks affected Visits/Rooms/users/devices/duties/runtime. Matching runtime release increments version. Teardown plus run deletion is atomic. Research algorithms, simulator event policies, metrics and historical results are unchanged. |

Queue helpers, workload repository, dependency algorithms, routing strategy implementations and schema were not rewritten. No active-assignment migration is required: all inventoried application writers serialize on Visit; queue uniqueness already exists in the database.

## API and business semantics

Scanner input/output fields remain unchanged; all ten Phase 1A database scenarios pass. Doctor start/complete still return assignment/status; duplicate or stale state is a controlled conflict. No queue-head restriction was introduced. Admin operations still use source/target IDs with current relative ordering. The API cannot distinguish an old intent whose IDs are still valid; this limitation is documented rather than adding a client precondition field.

No-show is still an internal method called by the simulation actor; no schedule or public cancellation policy was added. A checked-in/in-service trigger makes no-show return false. Completed steps are not cancelled. Reassignment/full-queue replacement do not exist as production clinical commands; schema fields are not treated as APIs.

Rerouting an active assignment remains unsupported. Completion, skip and ad-hoc steps use the existing READY/dependency rules. EWT remains (IN_PROGRESS + WAITING + CHECKED_IN) × effective average seconds. No travel time, clinical priority, candidate eligibility policy, tie rule or strategy change was made. Source block comparison confirms unchanged candidate construction/selection and dependency resolver (verification/semantics-preservation.json).

## Commit, audit and follow-up boundaries

Status/token/queue/runtime and successful queue audit mutations either commit together or roll back. Successful business events are only emitted after commit. Check-in replay and duplicate doctor/routing attempts do not emit another successful transition.

Heartbeat and visit/room invalidations are best effort with operation-only warnings. Event names and payloads are unchanged; emitAsync makes asynchronous rejections observable. Failure handling does not expose tokens or patient records.

Next examination routing is business-critical and is not put through the optional notification wrapper. Doctor completion commits before dispatching ready events. A rejecting routing handler is logged explicitly as a committed-exam/pending-routing failure and propagated; a retry does not repeat completion. The existing RoutingQueue and processPendingQueue/cron recover pending work, as demonstrated with an injected handler rejection against real MySQL. RoutingEngine's own existing log-and-return transaction-failure behavior is retained. Failed entries exceeding configured retries and process crashes remain operational limitations; no guaranteed delivery or atomic completion-plus-routing claim is made.

## Verification and boundaries

[Concurrency report](concurrency-test-report.md) separates 43 Phase 1B real-database scenarios, ten Phase 1A scenarios, test-only barriers and fault injection. A genuine InnoDB deadlock and actual lock-wait timeouts exercise the shared retry path; production code never adopts the test inversion. [Regressions](regression-results.md) records commands, unique test counts and intermediate failures. [Risks](remaining-risk-register.md) identifies remaining policy, deployment and recovery limits.
