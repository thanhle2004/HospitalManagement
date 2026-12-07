# Phase 1B real MySQL concurrency report

Date: 2026-11-26, Asia/Saigon. **PASS: 43 Phase 1B scenarios and all ten Phase 1A scenarios.** Evidence: [Phase 1B JSON](verification/lifecycle-mysql-tests.json), [final log](verification/lifecycle-mysql-tests-complete.log), [Phase 1A JSON](verification/phase1a-mysql-tests.json), [harness](../../../Backend/test/lifecycle.mysql.ts).

## Environment and isolation

Dedicated MySQL Community 8.0.41 instance, InnoDB, default REPEATABLE-READ, loopback 127.0.0.1:33371; data directory artifacts/phase1a-mysql/data was freshly initialized for this phase. Started with --no-defaults, mysqlx disabled and binary logging off. Identity was checked before schema work and again before cleanup; [identity](verification/mysql-identity.log). hospital_phase1b_test and hospital_phase1a_test were fresh databases created from the unchanged Prisma schema with db push --skip-generate. No configured application database or real patient data was used.

The Phase 1B harness requires explicit PHASE1B_DATABASE_URL, rejects unknown host/port/database, verifies @@datadir/@@port, and requires an empty Visit table. The Phase 1A harness retains its original target guard; only a report-output switch was added so previous evidence is never overwritten. Eight independent Prisma clients, each connection_limit=2, exercise production services/repositories. Separate clients provide operations, synchronization and assertions. These are service-level calls over real database transactions, not HTTP load tests or scanner hardware tests.

Routing and fixture teardown explicitly use transaction-local READ COMMITTED; other lifecycle transactions retain RR defaults. No global isolation setting was changed. The selected-room revocation case verifies fresh eligibility after a blocked room lock, rather than relying solely on a declared option.

## Synchronization and assertions

37 ordered cases pause the first operation immediately after a real Visit or Room FOR UPDATE lock, start a second independent client, observe a row in performance_schema.data_lock_waits, and release the first. This establishes contention and the first serialized operation without relying on Promise.all scheduling. The hook exists only in the test harness; production lock order is unchanged by tests.

Both meaningful orders are exercised for scan/cancel, scan/start, completion/routing, completion/next start, doctor/no-show, skip/routing, ad-hoc/completion, reorder/start, scanner relocation/scan and synthetic teardown/scan. Independent-room progress is separately verified by committing room B while room A's transaction is deliberately held. Six additional routing clients exercise repeated same-Visit dispatch after the deterministic two-client case.

After each ordered case, database assertions check: at most one active assignment per Visit; one in-service assignment per room; queue presence for CHECKED_IN/IN_PROGRESS, absence for WAITING/terminal; room/assignment equality; unique positions; runtime equals the in-service assignment; at most one successful check-in audit; and resolved prerequisites for advanced steps. Case-specific assertions verify audit counts, terminal outcomes, token deletion, dependency advancement and exact runtime ownership. Phase 1A assertions additionally verify consumption/timestamp/replay snapshots, rollback and EWT workload neutrality.

## Required scenario families

| Requested family | Result / evidence |
|---|---|
| A check-in/reorder | PASS both orders; no lost entry, unique positions, atomic audit. |
| B check-in/cancellation | PASS both orders; existing WAITING-only no-show semantics. |
| C check-in/start | PASS both orders; start-before-check-in rejects 409. |
| D duplicate/different-patient starts | PASS one successful transition/room owner; both possible patient winners tested. |
| E start/cancellation | PASS both orders; same checked-in trigger makes no-show false. Additional true cancellation of another WAITING Visit preserves current room owner. |
| F completion/cancellation | PASS both orders under existing no-show eligibility; no fabricated generic cancellation policy. |
| G duplicate completion | PASS one completion and one dependent assignment. |
| H completion/routing | PASS both orders, no duplicate assignment or lost progression. |
| I concurrent same-Visit routing | PASS deterministic two-client race plus six repeat clients. |
| J overlapping reorders | PASS unique positions and two consistent intervention audits. |
| K completion/next start | PASS both orders; next owner cannot be cleared by previous completion. |
| L independent rooms/visits | PASS controlled held-lock test; independent commit before release. |
| M Phase 1A | PASS all ten original real-MySQL scenarios; 33 Phase 1A service requests. |
| N clinical reassignment/full queue replacement | NOT APPLICABLE: no production command/caller found; RoomQueueEntriesRepository has create/delete/updatePosition, and reroutedFromId is schema-only. Existing scanner relocation is separately tested in both orders. |

## Complete Phase 1B results

| Scenario | Status | Actual asserted outcome |
|---|---|---|
| A check-in/reorder scan first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| A check-in/reorder reorder first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| B check-in/no-show scan first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| B check-in/no-show cancel first | PASS | {"first":"success","second":404,"actualMySQLLockWait":true} |
| C check-in/start scan first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| C check-in/start start first | PASS | {"first":409,"second":"success","actualMySQLLockWait":true} |
| D duplicate start | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| D two patients start first patient wins | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| D two patients start second patient wins | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| E start/no-show doctor first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| E start/no-show no-show first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| F complete/no-show doctor first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| F complete/no-show no-show first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| G duplicate completion advances dependencies once | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| H completion/routing completion first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| H completion/routing routing first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| I concurrent routing same Visit | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| I six repeated routing clients | PASS | {"activeAssignments":1} |
| J overlapping move-to-front requests | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| K completion/next-start completion first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| K completion/next-start start first | PASS | {"first":409,"second":"success","actualMySQLLockWait":true} |
| L independent room progresses while another is explicitly held | PASS | {"barrier":"Room FOR UPDATE held; second room committed before release"} |
| Audit failure rolls back real reorder | PASS | {"queueSnapshotUnchanged":true,"audits":0} |
| Shift end before doctor start | PASS | {"first":"success","second":403,"actualMySQLLockWait":true} |
| Check-in replay/completion replay first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Check-in replay/completion completion first | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| Optional skip/routing skip first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Optional skip/routing routing first | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| Ad-hoc step/completion addition first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Ad-hoc step/completion completion first | PASS | {"first":"success","second":400,"actualMySQLLockWait":true} |
| Routing revalidates a shift ended while selected room was blocked | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Concurrent overlapping shift creation | PASS | {"first":"success","second":409,"actualMySQLLockWait":true} |
| Critical routing follow-up failure retains committed completion and pending recovery | PASS | {"completion":"COMPLETED","recoveredBy":"existing processPendingQueue","activeNext":1} |
| Synthetic fixture teardown/check-in check-in first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Synthetic fixture teardown/check-in teardown first | PASS | {"first":"success","second":403,"actualMySQLLockWait":true} |
| Cancellation preserves another patient's runtime start first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Cancellation preserves another patient's runtime cancel first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Reorder/doctor start reorder first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Reorder/doctor start start first | PASS | {"first":"success","second":400,"actualMySQLLockWait":true} |
| Scanner room reassignment/check-in check-in first | PASS | {"first":"success","second":"success","actualMySQLLockWait":true} |
| Scanner room reassignment/check-in move first | PASS | {"first":"success","second":403,"actualMySQLLockWait":true} |
| Real synthetic InnoDB deadlock retried as whole transaction | PASS | {"attempts":[1,2],"atomicFinalNames":"deadlock-worker-1"} |
| Real MySQL lock timeout exhausts exactly three attempts | PASS | {"tries":3,"partialWrites":false} |

## Genuine database contention versus injected faults

The test-only deadlock fixture starts two independent transactions, writes different room rows, synchronizes both holders and requests the opposite row. InnoDB detected the actual cycle and rolled back a victim. Prisma reported **P2034**, meta modelName=Room. The shared classifier recognized it; total attempts were three across two workers (one victim retried once), and final room values belonged to one complete transaction rather than mixed partial writes. [Server deadlock trace](verification/mysql-deadlock.txt) includes the two transactions and rollback decision. This is a synthetic real-database deadlock, not an observed production lifecycle lock-order defect.

A separate holder keeps one room locked while a test transaction writes another row and waits with session-local innodb_lock_wait_timeout=1. All three actual failures surfaced as **P2010, MySQL code 1205**. The shared wrapper exhausted exactly three attempts, returned 503, and the earlier row update was rolled back every time. No injected Prisma error substitutes for this evidence. The connection-local timeout belonged only to the disposable test pool, which was disconnected and removed.

Injected faults remain separately labeled: admin audit-storage rejection verifies real transaction rollback; critical ready-event rejection verifies committed completion plus existing pending-queue recovery. Unit tests inject runtime CAS and permanent/transient Prisma errors; Phase 1A injects heartbeat/event and conditional-consumption faults around real transactions. No guaranteed notification or atomic completion-plus-routing delivery is inferred.

## Attempts, limitations and cleanup

Initial Prisma schema setup returned a generic schema-engine error; the diagnostic retry succeeded. The first Phase 1B harness stopped at an untyped test-hook callback before scenarios. A later expanded run passed its lifecycle cases but diagnostic capture expected a Status column; Prisma exposes SHOW ENGINE results as f0/f1/f2. The field handling was fixed and the complete run passed. Original logs and the intermediate JSON remain under verification/; passing reruns are not counted as additional distinct scenarios.

The harness deletes only its known synthetic fixture identities and disconnects all clients. Final JSON reports zero remaining visits, queues and rooms. Both test databases were then identity-checked, dropped, the server shut down, and the exact workspace data directory removed; [cleanup evidence](verification/mysql-cleanup.log).

Not tested: deployed DDL/isolation/pool configuration, sustained production load, HTTP transport loss during these cross-module tests, native scanner behavior, arbitrary SQL clients bypassing locks, global permission-catalog changes racing HTTP guards, and crash-durable event recovery. These do not turn the service-level MySQL evidence into a whole-system SERIALIZABLE or production deployment guarantee.
