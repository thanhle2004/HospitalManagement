# Shared lifecycle locking protocol

Final implementation reviewed 2026-11-26. The initial design/writer inventory was recorded before production changes. Source: Backend/src/prisma/lifecycle-locks.ts and the inventoried service callers. No global database isolation change, migration, process-local integrity mutex or hospital-wide lock was introduced.

## Canonical order and ownership

Existing-record order, skipping unused groups:

1. SimulationRun (only synthetic provisioning/creation/teardown).
2. Visit.
3. Room.
4. User (doctor identity, shift overlap and selected-room eligibility).
5. Device.
6. DoctorAssignment.
7. RoomRuntime, keyed by room ID.
8. VisitStep.
9. VisitAssignment.
10. VisitToken.
11. RoomQueueEntry, keyed by assignment ID.

Within a group, IDs are deduplicated and sorted: numeric ascending or explicit English lexical ordering for UUID strings. The helper uses fixed table/column identifiers from its private allowlist and binds every ID with Prisma.sql. Locks are SELECT ... FOR UPDATE and end with the transaction. Newly inserted records are owned through locked parents; no other caller can observe their uncommitted identity.

Visit ownership serializes workflow state, dependency resolution and active assignment creation. Room ownership serializes queue membership/order, duty roster mutation and runtime claims/releases. Child writes within an already-owned Visit/Room are protected by those parent locks even when not every row is separately selected FOR UPDATE. A writer must not acquire another Visit after taking a Room. Multi-room operations acquire the complete sorted room set before child mutation.

Check-in retains its Phase 1A Visit→Room→Device→Step→Assignment→Token→Queue order through the helper. Doctor start/complete add User and Runtime locks. They read current account/version, confirmed duty, assignment/step/Visit, queue and runtime after parent serialization. Shift creation locks Room then User, preventing overlap both within one room and for the same doctor across rooms. Confirmation/end/delete share Room ownership. Scanner relocation discovers old/new room IDs, locks both in sorted order before Device, and revalidates its original room, avoiding the old Device→Room FK inversion.

Room-only reorder deliberately takes Room without Visit. It changes only queue position/source and ActivityLog, never later acquires Visit, and revalidates source/target membership and current lifecycle under the Room lock. This avoids collecting every queued patient's Visit and prevents room→visit cycles. Completion/cancellation cannot remove an entry while reorder owns the room. Source removal before the lock is recognized, not repaired by recreating the row.

No-show cancellation discovers the Visit's room IDs outside the transaction, then locks Visit, sorted Rooms and corresponding Runtime keys before reading current steps/assignments. If an affected room is absent from the discovery set, LifecycleContention aborts and retries. The original WAITING-trigger rule is retained. Cleanup uses assignment-ID predicates so another Visit's runtime cannot be cleared.

Synthetic cleanup additionally locks its SimulationRun to coordinate provisioning and new synthetic Visits, then discovers/locks Visits and Rooms. Teardown and optional run deletion now share one transaction. Other clinical operations need no SimulationRun lock. This is per-run coordination, not a global simulator lock. The run's recorded fixture IDs are reread after locking.

## Isolation and discovery reads

PrismaService.transaction accepts an optional transaction-local isolation option; callers that omit it retain their existing defaults. The disposable server reports MySQL 8.0.41, InnoDB, default REPEATABLE-READ. Most lifecycle transactions perform authoritative consistent reads only after their parent/record locks, avoiding a pre-serialization RR snapshot.

Routing and synthetic teardown explicitly use READ COMMITTED for their own transactions. Neither changes global/server/session defaults for other application transactions. Routing first locks Visit and computes the existing candidate scores, then locks only the selected Room, discovers that room's relevant doctor/device IDs, locks User/Device and rereads selected-room eligibility before conditional READY persistence. The Room lock excludes coordinated shift changes; device/user row locks protect eligibility against direct status updates. Device creation requires its Room FK and relocation uses sorted Room locks. If eligibility changes, retry recomputes the whole decision. A deterministic integration case ends a duty while routing waits for Room and verifies no ineligible assignment is created.

Scoring is observational: other rooms' workloads can change concurrently. The strategy, candidate construction, eligibility predicate, tie order and EWT formula are unchanged. Sequential stable-state decisions remain identical. This does not guarantee globally optimal allocation or identical workload snapshots across simultaneous Visits. Locking all candidate rooms would unnecessarily serialize unrelated visits, so it is avoided.

Synthetic teardown's READ COMMITTED permits identity discovery under its Run lock before Visit/Room acquisition without pinning later authoritative reads to an old snapshot. Clinical graph changes are excluded once Visit ownership is held. New synthetic Visit creation takes the same Run lock.

InnoDB locks existing records and can take absent-key/gap locks for unique lookups under RR. Unique assignment and (room, position) constraints remain final safeguards, not substitutes for the parent protocol. Foreign-key writes may acquire additional engine locks; bounded deadlock handling remains necessary. No guarantee is made for direct SQL writers that bypass the protocol.

## Contention and operational limits

retryLifecycle performs at most three complete callback attempts with 10/20 ms delay. Callers perform discovery and open a fresh transaction inside that callback. It recognizes LifecycleContention (changed graph/CAS), Prisma P2034, raw MySQL 1205/1213 surfaced as P2010, and P2002 only for known RoomQueueEntry assignment/position keys. User email/code uniqueness and unspecified P2002 errors are permanent and never automatically retried.

Check-in retains its existing three-attempt loop and uses the shared classifier, with 503 exhaustion. Doctor transitions retain 409 exhaustion. Shared default exhaustion is 503. Routing preserves its existing internal log-and-return error boundary and pending-queue recovery behavior. Authorization/status errors are never retried. Transaction/pool timeouts and unrecognized errors are not indiscriminately replayed.

Prisma's existing default interactive maxWait/timeout remain unchanged (2s acquisition / 5s transaction in the installed client). Bounded tests release barriers before these limits; the synthetic lock-timeout test explicitly sets innodb_lock_wait_timeout=1 on its own test connection and exhausts three attempts. Production pool settings and sustained-load latency are not verified by this test.

No external effect occurs inside a retriable lifecycle transaction. Queue audit is a database write in that transaction. Notifications run after commit through an observable best-effort wrapper. Completion's routing event is business-critical, remains outside the completion transaction, and is handled separately; rejected follow-up can leave a completed exam with pending next routing, recoverable by the existing queue/cron. There is no outbox or exactly-once delivery claim.

## Lock examples

~~~mermaid
flowchart TD
  H[Identity hints] --> V[Sorted Visit locks]
  V --> R[Sorted Room locks]
  R --> A[Required User / Device / Duty / Runtime locks]
  A --> C[Current state and identity validation]
  C --> W[Atomic lifecycle, queue and audit writes]
  W --> K[Commit]
  K --> N[Best-effort notifications]
  K --> F[Separate business routing follow-up]
  C -->|changed graph| Retry[Bounded whole-operation restart]
~~~

~~~mermaid
sequenceDiagram
  participant D as Doctor/check-in
  participant Q as Queue reorder
  participant DB as MySQL
  D->>DB: Visit FOR UPDATE
  Q->>DB: Room FOR UPDATE
  Q->>DB: Current queue validation + position + audit
  Q->>DB: Commit
  D->>DB: Room lock acquired
  D->>DB: Current lifecycle validation + atomic mutation
  D->>DB: Commit
~~~

~~~mermaid
flowchart LR
  A[Visit A + Room A held] --> LA[Local lock domain A]
  B[Visit B + Room B] --> LB[Local lock domain B]
  LB --> CB[Commit B before A is released]
~~~

The independent-room test holds a real Room A lock through a controlled hook, commits Room B, verifies A is still WAITING, then releases A. It demonstrates progress by synchronization, not a latency comparison. Test-only inverse room writes deliberately induce a real InnoDB deadlock; that inversion is absent from production code. The server trace and P2034 retry, plus three actual 1205/P2010 timeout failures, are in the concurrency report.
