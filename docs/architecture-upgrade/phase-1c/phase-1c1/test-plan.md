# Phase 1C.2 / 1C.3 verification plan

**All future cases below are PROPOSED / NOT TESTED.** A design row is not PASS. The only fresh application test execution in Phase 1C.1 is 69 existing mocked/unit tests in six suites, all passed; [summary](verification/existing-test-summary.json), [Jest JSON](verification/existing-tests.json), [log](verification/existing-tests.log). Prior 1A ten and 1B 43 MySQL results remain prior evidence; no DB instance/schema was created or modified in this phase.

Executed from Backend:

```powershell
node node_modules/jest/bin/jest.js --runInBand --no-cache --runTestsByPath src/modules/check-in/check-in.idempotency.spec.ts src/modules/visits/visits.service.spec.ts src/modules/routing/routing-engine.service.spec.ts src/modules/doctor/doctor.service.spec.ts src/modules/rbac/rbac.service.spec.ts src/prisma/lifecycle-locks.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-1c/phase-1c1/verification/existing-tests.json
```

These suites use mocks, not production DB writes. No snapshots were updated. No new business tests were authored/run because behavior is not implemented. Build/typecheck/full lint/frontend/browser/DB/migration/physical-device tests were not rerun for documentation-only work. New read-only checks verify hashes, documentation coverage and local links.

## Unit matrix

| ID | Required test / oracle | Phase |
|---|---|---|
| U01 | assignedAt +600s/default/approved range extremes; immutable old deadline after config edit; exact milliseconds | 1C.2 |
| U02 | Reject fractional/out-of-range/NaN/unknown config fields; missing config fails readiness; QR TTL shorter than duration rejects update/activation | 1C.2 |
| U03 | Initial scan at d−1ms accepted, d/d+1 rejected; clock sampled after all locks, retries resample | 1C.2 |
| U04 | WAITING overdue only expires; checked-in/in-service/completed/cancelled/expired and synthetic no-op/reject as specified | 1C.2 |
| U05 | Expire sets EXPIRED/SUSPENDED/READY, leaves completed and locked dependencies unchanged; no ready event; token removed | 1C.2 |
| U06 | Resume expected generation, authorized duplicate actors, old-generation ABA rejection, no replacement of active assignment | 1C.2 |
| U07 | Patient cancellation across all states/history, Visit.startedAt ignored; positive started/completed evidence denies, ambiguous history fails closed | 1C.2 |
| U08 | Staff cancellation blocks any current IN_PROGRESS, preserves complete/skip, requires reason, no unrelated runtime clear | 1C.2 |
| U09 | Suspended/terminal exclusion in listener/cron/manual/direct route plus skip/ad-hoc gates and projection | 1C.2 |
| U10 | Narrow retry classifier, three full attempts, no auth retry; successful audit only once; audit failure rolls back | 1C.2 |
| U11 | Used-token replay after deadline before token expiry, equality, expiry/deletion/wrong room/IN_PROGRESS/COMPLETED | 1C.2 |
| U12 | Bounded due discovery, conservative Visit-wide exhaustion/backoff, stale failure bookkeeping and authorized reset | 1C.3 |
| U13 | Completion success despite follow-up failure only after approved semantic change; durable queue remains; notification failure observable | 1C.3 |
| U14 | New projection separates current and expired history, no stale/used QR display, stable assignment tie ordering, no-store | 1C.2 |

## Real MySQL matrix

T-R01 through T-R22 map one-to-one to the full initial state, both orders, responses/audits and final states in [race matrix](concurrency-and-locking-design.md). **All NOT TESTED.** Use disposable identity-verified MySQL/InnoDB and multiple independent Prisma clients; execute real services/repositories. Hooks live only in test harness. Observe lock waits and release controlled holders, not merely Promise.all or elapsed time. Every case asserts at most one active assignment/Visit; queue uniqueness/correct room; matching runtime; completed history/timestamps unchanged; tokens invalidated; correct dependency states and one successful lifecycle audit. Test rollback at each write boundary.

| ID | Additional real DB coverage / expected oracle |
|---|---|
| DB01 | Audit insert failure after expiry/resume/cancel writes rolls everything back; no event emitted |
| DB02 | Multiple scheduler processes with >batch-size backlog and poison oldest candidates; bounded work, later candidates progress, no duplicate audit |
| DB03 | Stop worker before commit/after commit, restart fresh client/process; durable rows rediscovered exactly as specified |
| DB04 | Kill after completion before event; new process routes from pre-existing queue; repeat recovery creates one assignment |
| DB05 | Rollback route then block failure bookkeeping while cancel/resume/operator reset wins; stale failure cannot change new generation |
| DB06 | Actual deadlock and lock-timeout recognition/whole-transaction retry/exhaustion without partial mutation; clearly distinguish synthetic inversion from production order |
| DB07 | Real UTC timestamp/driver roundtrip, DATETIME(3) precision, non-UTC host/session fixture, lock wait crossing deadline, DB clock failover assumptions documented |
| DB08 | Active history retention/partial cancellation, expired assignment distinguishable after new route, workload drops exactly one active assignment and check-in remains workload-neutral |
| DB09 | Drift from invalid queue/runtime/second active assignment fails closed, alerts, no silent destructive repair |
| DB10 | Independent rooms/Visits commit while another is held; config writer does not become hospital-wide routing lock |
| DB11 | All 10 Phase 1A and all 43 applicable Phase 1B scenarios rerun on approved new schema; any changed expected outcome justified by approved policy, not silently rewritten |

## Security and API matrix

| ID | Cases / expected outcome |
|---|---|
| S01 | Cross-patient read/resume/cancel 404 on new routes, no information/audit-success leak |
| S02 | NURSE without permission, non-NURSE with resume grant, out-of-scope/synthetic targets deny; ADMIN role alone not substitute |
| S03 | Staff cancellation/config/recovery without permission or required reason deny; stale config/queue version conflict |
| S04 | Wrong-room scanner, revoked device/version, expired device JWT, expired/deleted/old QR after resume deny; same-room authorized replay preserved |
| S05 | Patient logout/version and staff lock/revocation before final validation deny; revocation after defined auth linearization does not retroactively undo commit; test exact boundary |
| S06 | DTO rejects actor/room/deadline overrides; generic errors before lifecycle disclosure; code survives exception filter; no raw SQL/QR/clinical content in logs |
| S07 | Authenticated lifecycle reads minimize fields, BFF outward no-store, same-origin mutation checks, closed status unions handle new enums |
| S08 | Mutation response loss and duplicate versions, unrelated actor retries, obsolete suspension epoch, no duplicate audit |

## Migration and compatibility matrix

| ID | Required rehearsal |
|---|---|
| M01 | Empty disposable schema plus legacy schema clone; additive enums/nullable fields/indexes; generated client and old/new reader compatibility |
| M02 | Every legacy category from rollout table, idempotent bounded B backfill, original assignedAt unchanged; no immediate unannounced suspension |
| M03 | Valid/expired/short-lived/missing/used QR migration exceptions; replacement explicitly approved, old token unusable, no raw token audit |
| M04 | Mixed-instance rollout blocked; enabled policy cannot produce null-deadline real WAITING; scheduler flag off does not bypass scanner deadline |
| M05 | Feature disable/re-enable retains immutable deadlines and SUSPENDED/EXPIRED/audits; incompatible old binary rollback rejected; backup/restore rehearsal |
| C01 | Existing device login/check-in body/status, successful replay, doctor start/completion body, admin relative reorder, workflow dependencies |
| C02 | Existing simulator PatientGenerator no-show remains cancellation, synthetic deadlines null, markers checked twice, cleanup barriers preserved; new production retry/backoff/exhaustion and completion-response policy do not change synthetic caller behavior |
| C03 | Stable sequential candidates/EWT/ties match baseline; expiration changes workload input only; all strategy tests and protected hashes |
| C04 | Relevant backend/HTTP contract and frontend contract tests, backend/frontend typechecks, backend build, scoped lint; known unrelated failures reported separately |

Stop implementation/activation on duplicated assignment, illegal terminal resurrection, wrong runtime release, unauthorized action, missing deadline enforcement, lost durable work, unexpected research hash drift or migration data loss. Do not run expensive benchmarks or use real patient fixtures. Preserve failed attempts and all real contention traces; report unique test counts, not repeated-run sums. Physical two-phone/camera/Wi-Fi/HTTPS verification belongs to later interface deployment and is not inferred from backend tests.
