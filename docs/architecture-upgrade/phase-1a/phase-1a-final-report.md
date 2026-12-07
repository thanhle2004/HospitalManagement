# Phase 1A final report

Date: 2026-11-25 (Asia/Saigon). **Verdict: GO for the scoped Phase 1A implementation.** All twelve completion gates passed within the documented local verification scope. This is not a claim that the wider lifecycle races, deployed environment or Phase 1B are complete.

## Completed implementation

The existing device QR check-in now authorizes current state inside a locked transaction, conditionally consumes tokens, commits statuses/queue/success audit atomically, and recognizes a previously committed assignment. Heartbeat and event errors after commit are observable without converting business success to an application failure. The existing scanner request/response shape is retained; no schema migration is needed.

The lock order is Visit → Room → Device → VisitStep → VisitAssignment → VisitToken → RoomQueueEntry. The room lock serializes append allocation; assignment and room-position uniqueness remain database safeguards. Authoritative reads occur after locks, with three bounded retries for recognized deadlock/unique conflicts and controlled 503 on exhaustion. See [implementation report](implementation-report.md) for assumptions and exact predicates.

## Retry semantics

Unexpired same-token retries from a currently authorized scanner return existing CHECKED_IN or IN_PROGRESS state, with the persisted queue position. They do not consume again, reset timestamps, reenqueue, duplicate success audits/events, or rewind later state. An administrator's later fractional position is preserved. COMPLETED returns 409 because the existing schema has no retained queue receipt. Expiry remains 409, deletion/revocation 404, unauthorized scanner/room 403. Missing or inconsistent committed evidence fails closed.

## Verification

| Completion gate | Evidence / status |
|---|---|
| Transaction-safe authoritative validation | PASS: post-lock reads and conditional transitions; real room-lock/device-revocation scenario. |
| Idempotent duplicates and lost-response retries | PASS: sequential unit tests and real 2-/8-request duplicate scenarios. |
| Exactly one queue and stable position | PASS: committed DB assertions, full retry snapshots, fractional-position test. |
| Token transaction consistency | PASS: failed real conditional update and rollback after queue insertion. |
| Post-commit heartbeat and event failure isolation | PASS: synchronous/asynchronous unit faults and real committed database scenario. |
| Scanner compatibility | PASS: strict DTO/controller tests and unchanged response fields; hardware not tested. |
| Real MySQL concurrency | PASS: MySQL 8.0.41 / REPEATABLE-READ, eight clients, ten scenarios, 33 service calls. |
| Relevant regressions | PASS: 109 distinct backend tests across 14 suites; backend typecheck/build/scoped lint; frontend typecheck and five unit tests. |
| Routing/EWT unchanged | PASS: production workload query unchanged, real before/after workload equality, routing regression suites. |
| Research preservation | PASS: 37,063 baseline files compared; only five intended source/test files changed and one new source test added. All historical benchmark files, routing/EWT sources, Prisma schema and frontend sources match their baseline hashes. |

[Concurrency report](concurrency-test-report.md) distinguishes real transactions from fault injection and unit retry tests. [Regression report](regression-results.md) lists exact commands, counts, original failed attempts and excluded checks. Temporary test fixtures were removed; identity-verified database drop, server shutdown and data-directory removal are recorded in [cleanup](verification/mysql-cleanup.log).

## Changed files

Production:

- Backend/src/modules/check-in/check-in.service.ts
- Backend/src/modules/check-in/check-in.controller.ts
- Backend/src/modules/routing/repositories/visit-tokens.repository.ts

Tests:

- Backend/src/modules/check-in/check-in.service.spec.ts — updates normal/retry fixtures; retains existing no-show characterization. The old mock-only same-room concurrency case is superseded by real MySQL multiple-patient coverage.
- Backend/src/modules/check-in/check-in.phase0.spec.ts — updates the original defect characterization to the fixed behavior; baseline execution evidence retained.
- Backend/src/modules/check-in/check-in.idempotency.spec.ts — new authorization, retry, lifecycle, rollback and post-commit cases.
- Backend/test/check-in.fixture.ts — explicit mock-only state/rollback fixture.
- Backend/test/check-in.mysql.ts — opt-in disposable-server identity-guarded real integration harness.

Documentation/evidence: the four Phase 1A reports and verification/ artifacts (baseline/final status, hashes, test results and logs). No project package/config/schema files were changed by this phase. Existing dirty files remain user-owned; initial/final statuses must be read relative to each other, not mistaken for a clean HEAD diff. No commit or push was performed.

## Remaining risks and Phase 1B readiness

Phase 1A covers check-in versus check-in. Other writers do not yet uniformly follow the lock protocol. Cancellation, doctor start/complete, admin reorder, queue replacement and routing interactions need a shared protocol and real interleaving tests in Phase 1B. This phase leaves those methods and semantics untouched; cancelNoShow is unchanged.

Notifications remain in-process best effort, without durable delivery or recovery if the process dies after commit. Awaited operational work can delay a response if it hangs; retries recover committed business state. No original queue receipt survives completion, so completed retries remain controlled conflicts. The current valid scanner/token is required even for retry: there is no authorization bypass for expired credentials.

No actual MySQL deadlock was induced; bounded conflict handling was exercised with injected Prisma errors, while real duplicate/multiple-patient contention passed without exposed errors. This is not a capacity test, scanner HTTP/hardware end-to-end test, or proof of deployed schema/isolation. Transaction timeout/pool failures and broader lifecycle contention remain operational concerns. Full backend lint has the Phase 0 pre-existing research errors; default frontend Turbopack has its known baseline worker failure. Neither was changed or claimed fixed.

The implementation and harness are ready to support a separately authorized Phase 1B effort with the preservation gate now passed. Phase 1B was not started. No patient-scans-room QR, dynamic QR, nurse UI, PWA changes, navigation, travel-time logic, routing strategy changes, new FIFO policy, benchmark runs or outbox were introduced.

## Reports

- [Implementation](implementation-report.md)
- [Concurrency](concurrency-test-report.md)
- [Regressions](regression-results.md)
- [This final assessment](phase-1a-final-report.md)
