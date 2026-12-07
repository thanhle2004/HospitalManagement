# Phase 1A concurrency test report

Date: 2026-11-25 (Asia/Saigon). **PASS: 10 real MySQL scenarios, 33 service requests**, using eight independent Prisma clients and production service/repositories. [Machine-readable results](verification/mysql-tests.json), [execution log](verification/mysql-tests-final.log), [harness](../../../Backend/test/check-in.mysql.ts).

## Isolated database environment

MySQL Community 8.0.41, InnoDB, REPEATABLE-READ; Prisma 5.22. Dedicated server started with --no-defaults, loopback binding, port 33371, mysqlx disabled, no binary log, and workspace-only artifacts/phase1a-mysql/data. No configured application database was used. The server identity was checked before schema creation; [identity evidence](verification/mysql-identity-resume.log). The fresh hospital_phase1a_test database was created from the unchanged Prisma schema with db push --skip-generate; [schema log](verification/mysql-schema-retry.log). No migration or seed ran against a shared database.

The harness requires explicit PHASE1A_DATABASE_URL, rejects any hostname/port/database except 127.0.0.1:33371/hospital_phase1a_test, verifies @@datadir, and requires an initially empty Visit table. It never reads DATABASE_URL. Each client has a separate connection pool (limit 2). Fixtures use random UUID identifiers, synthetic patients, fresh rooms/types/devices/flows/steps/assignments/tokens. No process-local lock substitutes for MySQL locking.

## Scenarios and committed assertions

| Scenario | Concurrent width / total requests | Result and final assertions |
|---|---:|---|
| Same assignment, two simultaneous requests, then discarded-response retry | 2 / 3 | PASS: identical response; one queue and success audit; token consumed; synchronized status/timestamp; replay snapshot unchanged. |
| Same assignment, eight simultaneous requests, then retry | 8 / 9 | PASS: same guarantees across eight independent clients; no exposed unique conflict. |
| Eight distinct assignments in one room; fractional reorder then retry | 8 / 9 | PASS: positions exactly 1..8, one row/audit per assignment; workload before equals after; intentionally changed position 0.5 preserved. |
| Failed conditional token consumption | 1 / 1 | PASS: production conditional update given mismatched assignment affects zero rows; 409; original token, assignment, step and queue remain pristine. |
| Failure after token/status/queue writes, then retry | 1 / 2 | PASS: injected successful-audit storage error rolls back real database writes; subsequent retry commits normally. |
| Heartbeat plus asynchronous event failure after commit | 1 / 1 | PASS: response remains success; queue/token/status/audit committed; both operational warnings observable. |
| IN_PROGRESS and COMPLETED retry | 1 / 3 | PASS: IN_PROGRESS preserved with original checkedInAt; COMPLETED returns 409 after queue removal; no recreation. |
| Expiry then deletion after initial commit | 1 / 3 | PASS: expired 409, deleted/revoked 404; exactly one success audit/queue remains. |
| Cross-room scanner | 1 / 1 | PASS: generic 403; both assignments remain unmodified. |
| Device revoked while room lock is held by another transaction | 1 / 1 | PASS: check-in reads committed inactive device after serialization and rejects 403; no queue/token/status mutation. |

Initial-state assertions check WAITING/ASSIGNED, null usedAt/checkedInAt, zero queue rows and zero successful logs. Committed-state assertions check CHECKED_IN on both lifecycle records, matching non-null timestamps, correct room, exactly one queue and exactly one successful log. Routing neutrality uses the production countWorkloadByRoom repository before and after real check-ins. Duplicate replay compares the full business snapshot, including persisted queue enqueue time.

## Reliability scope and limitations

Requests are simultaneous calls to the production service with independent database connections, not mocked transactions and not HTTP load tests. DTO/controller compatibility is separately tested. The lost-response test discards a successful result, then retries; it does not sever a TCP response mid-flight. Faults for failed token predicate, audit persistence and post-commit operations are deliberately injected while the surrounding writes/rollback run on MySQL.

No actual MySQL deadlock was observed in these scenarios. Unit tests inject Prisma P2034/P2002/P2010 conflicts to verify bounded retry and 503 exhaustion; this is not a production stress or forced-deadlock test. Full HTTP authentication, scanner hardware, deployment isolation/DDL, admin reorder versus check-in, cancellation versus doctor/check-in, and process crash event delivery were not integration-tested. Phase 1B owns the wider lifecycle locking protocol.

## Attempts and cleanup

Initial attempts used a process-specific temporary directory that was unavailable to later execution cells, and restricted loopback access failed. A dedicated workspace data directory and unrestricted loopback commands resolved this. First schema setup returned a generic schema-engine error; diagnostic retry succeeded. The first integration harness attempt failed before fixtures at a CommonJS assert default-import mismatch; corrected to namespace import, then all scenarios passed. These were environment/harness failures, not hidden passing application results; original logs remain in verification/.

The harness deletes its known fixture IDs in foreign-key order and disconnects every Prisma client. Dedicated database/server cleanup is recorded in verification/mysql-cleanup.log. The unchanged project schema and test harness remain; generated MySQL data files are removed after server shutdown.
