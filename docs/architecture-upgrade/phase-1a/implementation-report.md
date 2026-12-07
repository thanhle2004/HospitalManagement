# Phase 1A implementation report

Date: 2026-11-25 (Asia/Saigon). Baseline captured 2026-11-20 before production edits; work resumed after interruption. Scope: existing device-scanned patient QR check-in only.

## Baseline and confirmed root causes

All Phase 0 reports were reviewed and the actual service, controller, DTOs, repositories, device authentication, event consumers, Prisma transaction wrapper and schema inspected. The original service authorized token/assignment state before its transaction, then unconditionally marked the token used. A second scan rejected a consumed token without examining committed success. Heartbeat failure after commit rejected the response and prevented notification publication. These findings were reproduced in the seven passing baseline characterization tests, which intentionally encoded the original defective behavior.

[Initial Git status](verification/initial-git-status.txt), [relevant before hashes](verification/relevant-source-before.json), [full before hashes](verification/source-before.json), and [baseline tests](verification/baseline-tests.json) preserve the starting point. The checkout already contained extensive simulation/research and frontend changes; Phase 1A did not reset or commit them. MySQL/Prisma provider configuration was inspected without using the configured application database for testing.

## Production changes

- CheckInService: authoritative transaction validation, assignment-scoped replay recognition, conditional transitions, bounded contention retries, and isolated post-commit operations.
- VisitTokensRepository: a minimal identity pre-read supplies lock targets; consumeUnused replaces unconditional markUsed with a conditional update inside the caller's transaction. No other production caller used markUsed.
- CheckInController: forwards the authenticated device tokenVersion so a revocation between guard execution and the transaction is rechecked. Internal simulator calls retain the existing optional-version signature; device existence, status, type and room are always revalidated.

No schema migration, dependency, Routing Engine, EWT, ordering algorithm, cancellation, doctor, PWA or nurse change was introduced. The existing cancelNoShow method is unchanged; see [scope check](verification/scope-check.json).

## Transaction and locking design

Each attempt performs an identity-only token lookup outside the transaction. Those values are hints, never authorization. Inside a fresh Prisma interactive transaction, parameterized SELECT ... FOR UPDATE statements acquire locks in this order:

1. Visit, by hinted visit ID.
2. Room, by hinted room ID (serializes append allocation among check-ins in this room).
3. Device, by authenticated ID.
4. VisitStep, by hinted step ID.
5. VisitAssignment, by token assignment ID.
6. VisitToken, by token ID.
7. RoomQueueEntry, by its unique assignment ID (including an absent-key lock where InnoDB applies it).

All authoritative reads follow these locks. They validate device ACTIVE/QR_SCANNER and JWT version; exact token identity/assignment; assignment-room/device-room equality; unchanged step/visit relationships; expiry; Visit WAITING or IN_PROGRESS; room ACTIVE and matching step room type; assignment/step lifecycle; existing queue and successful audit. Wrong-room rejection is generic and happens before exposing expiry, lifecycle or queue details. Known-assignment HTTP rejections receive a best-effort failure audit, including wrong-room attempts; unknown tokens cannot be attached to an assignment audit.

This uses the existing PrismaService.transaction wrapper and its default interactive transaction limits (Prisma 5.22 defaults: maxWait 2 seconds, timeout 5 seconds); it does not change global isolation. The disposable MySQL 8.0.41 server reported REPEATABLE-READ. InnoDB locking reads see current committed rows; no consistent read occurs in this transaction before all locks are acquired. Therefore the subsequent consistent-read snapshot starts after serialization. A changed identity graph fails closed instead of following unlocked replacement rows. This assumes transactional InnoDB tables and fresh interactive transactions; deployment configuration must retain those properties.

Locks are scoped to the affected visit, room and records, not global. Existing unique constraints on queue visitAssignmentId and (roomId, position) remain final integrity checks. P2034 conflicts/deadlocks, P2002 unique conflicts, and raw MySQL 1205/1213 reported through P2010 trigger whole-transaction retry, at most three attempts with 10/20 ms delay. Exhaustion is controlled HTTP 503. Other failures propagate and roll back; arbitrary failures are not blindly retried. Default transaction/pool timeouts can still fail under overload. Opposite lock orders in other lifecycle writers are Phase 1B work, not claimed solved here.

## Atomic initial transition

The token update requires the expected token ID, assignment ID, usedAt NULL, and expiresAt >= the captured validation timestamp; exactly one affected row is required. Assignment update requires WAITING and checkedInAt NULL; step update requires ASSIGNED. Both counts must equal one. The transaction then uses the existing room max-position + 1 allocator, inserts AUTO_CHECKIN queue entry and inserts one successful CheckInLog. Token consumption, both statuses, timestamp, queue and audit commit together or all roll back. Expiry lifetime and equality boundary are unchanged.

Room eligibility here means the existing assigned room is active and has the required type. Check-in does not rerun routing or require a newly selected doctor; RoomRuntime is unchanged. WAITING and CHECKED_IN both contribute to routing waitingCount, so this transition does not add workload. Physical queue insertion is not counted again.

## Assignment-scoped idempotency policy

| Current condition | Result |
|---|---|
| Valid unused token, WAITING assignment, ASSIGNED step, active Visit/room, no queue | Commit one initial check-in; return CHECKED_IN and allocated position. |
| Consumed unexpired token for same assignment, CHECKED_IN assignment/step, timestamp, queue and successful audit present | Return existing CHECKED_IN result; no business writes or duplicate success event/audit. |
| Same committed evidence, assignment and step IN_PROGRESS | Return IN_PROGRESS and existing position; never rewind. |
| COMPLETED | HTTP 409; no mutation or queue recreation. Existing completion deletes the queue and schema retains no historical position receipt. |
| Expired token, even after successful check-in | HTTP 409; fail closed. |
| Deleted/revoked token or changed token/assignment identity | HTTP 404; deletion is token revocation in this schema (no revokedAt column). |
| Inactive/revoked scanner or different room | HTTP 403 without assignment/queue data. |
| Consumed token without matching committed evidence, cancelled/inconsistent lifecycle, inactive/mismatched room | HTTP 409, no successful transition. |

Authorization is current room-scanner authorization plus possession of the same valid opaque token, not a client-supplied assignment ID. Another currently authorized scanner in the same room can retry. The API has no independent assignment identifier to substitute. An unrelated valid token addresses its own assignment; a token whose relationship changes between hint and locked read is rejected.

Retries preserve usedAt, checkedInAt, queue row and position, statuses, and successful audit count. They do not allocate another position. If an administrator intentionally reorders later, retry returns the existing current fractional position; it does not restore the pre-reorder position. Without a receipt column, the service does not claim immutable historical response bytes across independent lifecycle/admin changes. Lost-response retries before those changes return the committed response unchanged.

## Post-commit reliability and API

Heartbeat and each notification run through separate best-effort handlers after commit. Both synchronous listener throws and asynchronous publication rejection are caught, logged with the operation name, and cannot turn the committed business result into an application error. All operations are attempted independently. Successful replays can refresh heartbeat but do not republish business transition events. Failure-audit errors are similarly observable and do not mask the original rejection. Logs omit QR values and patient data.

Event names and VisitUpdatedEvent/RoomQueueUpdatedEvent payloads are unchanged. Publication now uses emitAsync to observe asynchronous rejection. Nest listeners that suppress their own errors retain Nest's logging behavior. Delivery is best effort: there is no outbox, durable retry, crash recovery, or guaranteed delivery. A hanging operational dependency can still delay the response because handlers are awaited; client transport loss is handled by retry, not claimed prevented.

POST /check-in remains device-JWT protected, strict request { token: string }, response { visitStepId, status, roomId, queuePosition }. No new request field or QR format is required. Existing HTTP route/status configuration is unchanged. Intentional behavior changes are successful authorized consumed-token retries, later IN_PROGRESS status, fail-closed transaction validations, and controlled contention 503. DTO/controller unit coverage verifies the scanner contract; native scanner hardware was not tested.

See [concurrency evidence](concurrency-test-report.md), [regressions](regression-results.md), and [final assessment](phase-1a-final-report.md).
