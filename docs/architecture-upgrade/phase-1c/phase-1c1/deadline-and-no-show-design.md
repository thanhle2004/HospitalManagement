# Deadline, expiration and scheduler design

**PROPOSED**, except approved policy stated in [business policy](approved-business-policy.md). New behavior has not run.

## Time and QR contract

Assignment creation uses one primary-DB UTC timestamp after Visit/selected-room/eligibility locks. Explicitly write assignedAt from that value and `checkInDeadlineAt = assignedAt + checkInDeadlineSeconds`. Read one coherent committed config row under local READ COMMITTED immediately before creation; no local cache or process environment override. A concurrent duration edit may yield the old or new committed row according to read order; store the resulting deadline once. Changes never rewrite prior deadlines.

For initial check-in, acquire every required lifecycle/authorization lock, validate identity, then issue a **separate** `SELECT UTC_TIMESTAMP(3)` statement. Use that sampled time for deadline/QR predicates and checkedInAt. Do not embed the clock in a statement that waits for the locks: MySQL evaluates current-time functions once at statement start. [MySQL 8.0 time functions](https://dev.mysql.com/doc/refman/8.0/en/date-and-time-functions.html). Millisecond precision matches proposed DATETIME(3); DATETIME is stored under an explicit UTC convention, with UTC sessions/driver conversion verified during migration tests. [MySQL date/time types](https://dev.mysql.com/doc/refman/8.0/en/datetime.html).

Recommend locked validation time, not HTTP arrival time: `now < deadline` permits initial check-in; `now >= deadline` rejects. A timely arrival blocked past deadline loses initial eligibility. A valid check sampled before deadline may commit after it; eligibility linearizes at sampled locked validation, not commit/response time. Retries resample after locks. Owner approval O06/O07 required; client time is never authoritative. DB failover clock regressions and NTP health remain deployment risks; no grace/skew margin is silently added. Deterministic tests inject a transaction-clock adapter; real tests query server time and use lock barriers without changing production clocks.

| Clock/value | Meaning and rule |
|---|---|
| assignedAt | New allocation creation, not Visit creation or physical arrival |
| checkInDeadlineAt | Immutable allocation arrival deadline, normally +600s |
| VisitToken.expiresAt | QR security validity, independently configured (current default +1800s) |
| Device JWT exp | Device session expiry (current default 12h); requires renewed device authentication independently |
| checkedInAt | Successful initial check-in validation time, not retry time |

QR security expiry retains Phase 1A equality: token valid when `now <= expiresAt`. Initial scan must satisfy both that and `now < deadline`. Do **not** clamp QR expiresAt to deadline: a valid consumed token can replay after deadline while preserving Phase 1A security, queue and audit checks. Replay after token expiry still rejects; completed replay remains 409. New expiration deletes token atomically, so old QR cannot locate a resumed assignment.

If configured QR TTL is shorter than deadline, initial authorization closes early even though workload remains until deadline. No refresh/regeneration exists today. Recommend activation validation requiring QR TTL >= maximum enabled deadline (and coherent instance QR config), and reject a duration increase violating it. With current 1800s QR default, proposed deadline range 60–1800s is compatible. Longer QR TTL never extends arrival eligibility. If the owner chooses shorter TTL, a separately approved refresh design is needed; a hypothetical refresh may replace only an unused WAITING token before deadline and must never extend that deadline or reset a consumed token. No regeneration endpoint is in this implementation plan.

## Administrator configuration

Global persisted singleton `checkInDeadlineSeconds`, integer seconds, default 600; proposed allowed range **60–1800 inclusive (OWNER APPROVAL REQUIRED)**. Compare global simplest design against room-type/room overrides (unnecessary scope/precedence complexity) and environment-only (restart/multi-instance inconsistency, lacks approved admin operation). Use new `lifecycle.config.read`/`lifecycle.config.manage`, administrator effective role plus permission, expected config version, transaction audit old/new duration and actor. Only deployment operator enables flags after gates; duration API cannot toggle them. Restarts reread DB; concurrent updates use version CAS. Missing/invalid config returns 503 POLICY_NOT_READY for policy-dependent new allocation, triggers readiness failure and leaves durable routing work; never silently substitute 600 after activation. Seeded default is explicit, not a runtime overwrite fallback.

## Atomic production expiration

New operation `expireWaitingAssignment(assignmentId)` is distinct from legacy `cancelNoShow`. Discover Visit/Room/step/token IDs only; fresh retriable transaction acquires Visit→Room→Runtime→Step→Assignment→Token→Queue where needed. Re-read graph and both Visit/Patient simulation markers; reject synthetic records even when called directly. Revalidate active Visit, WAITING assignment, ASSIGNED step, nonnull expired deadline, no second active assignment/no IN_PROGRESS conflict, and no physical queue/runtime claim for this WAITING allocation. Corrupt queue/runtime preconditions stop with integrity alert; do not silently destroy clinical state.

After locked DB time confirms expiration, atomically:

1. Conditional WAITING→EXPIRED, set expiredAt; retain assignment and timestamps, cancelReason null.
2. Delete that assignment's VisitToken; no other assignment token changes.
3. ASSIGNED→READY for the expired step; preserve all completed/skipped steps and dependencies, other READY/LOCKED states unchanged.
4. Set Visit SUSPENDED/suspendedAt, increment lifecycleVersion; remove all its RoutingQueue rows including failed/exhausted siblings.
5. Write one `ASSIGNMENT_EXPIRED_VISIT_SUSPENDED` durable audit with both before/after states, assignment/Visit IDs, reason DEADLINE_MISSED and system actor. No duplicate suspension event row is necessary.

No assignment creation, dependency satisfaction or automatic routing event. Queue/runtime should be absent for the expired allocation and remain so; other patients' runtime untouched. EXPIRED falls outside existing workload status whitelist: workload release is a lifecycle input change, not formula change. Commit precedes best-effort Visit notification (and room workload invalidation using existing event if required). Duplicate worker returns no-op; changed deadline/status revalidation returns not-eligible; three contention attempts then controlled failure recorded operationally. Failed audit rolls back suspension and expiration together.

Late scanner request returns 409 ASSIGNMENT_DEADLINE_EXPIRED without consuming token or expiring Visit itself. Scheduler may subsequently suspend. API projection can show WAITING with deadlineElapsed=true/pending expiration; it must not claim SUSPENDED before persisted transition. This avoids throwing an HTTP error inside a transaction whose cleanup was expected to commit.

## Fifteen-second worker

Use existing Nest scheduling infrastructure, disabled in this phase and default-off in proposed rollout. Local run-in-progress flag may avoid overlapping work on one instance but is only an efficiency control. Multi-instance correctness comes from Visit/Room locks and predicates.

Illustrative discovery (not executed): status WAITING, deadline nonnull and <= DB cutoff, Visit active, `Visit.simulationRunId IS NULL AND Patient.simulationRunId IS NULL`; order deadline,id; limit 100. Proposed batch size 100, concurrency 4 and at most one batch per tick are initial operational settings, not benchmarked capacity. Use `(status,checkInDeadlineAt,id)` index; join filters verified by EXPLAIN during disposable rehearsal. Candidate IDs are hints. Process one assignment/Visit per short transaction, not whole batch. Each worker rechecks clock/flags/markers/current state. No external notification under locks.

Failures do not abort siblings. Keep failed candidate discoverable; record sanitized error/attempt metric. Use bounded keyset pages/cursor between ticks and wrap to oldest, plus bounded local failure cooldown, to avoid poison oldest rows starving later ones. Restart clears cursor but database deadlines remain; multiple instances may rediscover same rows safely. Scheduler lateness is measured `expiredAt-deadline`; 15 seconds is cadence, not guaranteed expiry latency. Check-in enforces deadline even when worker disabled or delayed for already-policy assignments. Controlled feature-disable semantics are in [rollout](migration-and-rollout-plan.md).
