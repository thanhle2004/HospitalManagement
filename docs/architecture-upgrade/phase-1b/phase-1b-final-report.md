# Phase 1B final report

Finalized: 2026-11-27 (Asia/Saigon). Verification runs: 2026-11-25–26.

## Executive summary

**GO for the verified Phase 1B scope.** All twenty applicable mandatory gates pass. Existing application lifecycle writers now coordinate through shared database locks, current-state validation and bounded whole-transaction retries. This verdict is not deployment certification. No Phase 1C work, schema migration, commit or push was performed.

Confirmed causes were inconsistent serialization between writers, validation outside transaction protection, queue mutation separated from audit, and runtime/workflow updates without a common ownership boundary. The baseline audit-failure reproduction used the actual admin service with mocked repositories; it is not presented as a real-database baseline race.

## Completion gates

| Gate | Result | Evidence |
|---|---|---|
| G01 Writer inventory | PASS | Preimplementation writer matrix and repository/caller review. |
| G02 Shared protocol | PASS | Shared helper, canonical ordering and protocol report. |
| G03 Protected authoritative validation | PASS | Current graph/state/eligibility checks under parent locks; transaction-local READ COMMITTED for routing and teardown. |
| G04 Check-in/reorder | PASS | Real MySQL scenario A, both orders. |
| G05 Check-in/cancellation | PASS | Scenario B, both orders. |
| G06 Check-in/doctor | PASS | Scenario C and completion/replayed-check-in cases. |
| G07 Concurrent starts | PASS | Scenario D, same and different assignments; one room owner. |
| G08 Duplicate completion | PASS | Scenario G and dependency/routing assertions. |
| G09 Completion/cancellation | PASS | Scenario F, both orders. |
| G10 Concurrent routing | PASS | H/I, two ordered clients and six additional clients. |
| G11 Runtime consistency | PASS | D/E/F/K plus cancellation of another patient's visit. |
| G12 Queue relationships | PASS | A/J and final invariant assertions across lifecycle cases. |
| G13 Real cross-module MySQL | PASS | 43 successful Phase 1B scenarios. |
| G14 Deterministic interleavings | PASS | 37 ordered cases observe actual data_lock_waits; independent room commits before held-room release. |
| G15 Real contention/retries | PASS | Genuine synthetic InnoDB deadlock (P2034), successful whole-transaction retry; three actual 1205 timeouts (P2010), controlled exhaustion and rollback. |
| G16 Phase 1A | PASS | All ten original MySQL scenarios; 33 calls. |
| G17 Regression/build | PASS | 254 distinct backend tests, five frontend tests, both typechecks, backend build and scoped lint. |
| G18 API/business compatibility | PASS | Existing selection, relative reorder, cancellation, dependency and event contracts retained. Relative IDs cannot identify stale intent while still valid; limitation documented without API redesign. |
| G19 Routing/research | PASS | Source-block comparisons and protected-file SHA-256 checks; no strategy, formula, schema or benchmark changes. |
| G20 No critical in-scope defect | PASS | No unresolved critical integrity defect observed in inventoried writers and tested scenarios. Remaining bounded risks below. |

Scenario N (clinical reassignment/full queue replacement) is NOT APPLICABLE: no production command implements these operations. Scanner relocation exists and was tested separately. See the inventory and concurrency report for source evidence and the complete scenario matrix.

## Implementation results

Canonical order: **SimulationRun (synthetic only) → Visit → Room → User → Device → DoctorAssignment → RoomRuntime → VisitStep → VisitAssignment → VisitToken → RoomQueueEntry**. Same-entity IDs are deduplicated and sorted. Discovery establishes identities only; protected reads revalidate them. Room-only reorder never acquires a later Visit lock. Selected-room routing does not lock every candidate room. There is no hospital-wide lock or global isolation change.

The shared helper binds locking-query values and retries recognized contention at most three times. Permanent business/authorization errors and unrelated uniqueness errors are not transient. Doctor transitions use controlled conflict responses; check-in retains its Phase 1A contract.

Hardened writers include check-in, no-show cancellation, admin reorder/audit, doctor duty confirmation/start/completion, doctor shift changes, scanner relocation, routing persistence, ad-hoc/skip workflow edits, and synthetic fixture provisioning/teardown. Runtime ownership/version checks and conditional transitions are transactional. Noncritical notifications cannot turn a committed mutation into a reported failure. Completion and next routing remain separate transactions: critical routing errors remain visible and the existing pending-queue recovery is retained. No outbox or exactly-once delivery is claimed.

## Changed files

Exact source/test paths are in [changed-code-files.json](verification/changed-code-files.json): eleven production TypeScript files, nine spec files, and two MySQL harnesses. This includes the new shared helper and spec, the new lifecycle harness, and the Phase 1A harness report-destination option. The additional [baseline reproduction](../../../Backend/test/phase1b-baseline-races.cjs) captures the preimplementation admin audit failure. Eight reports and verification scripts/logs/JSON were created in this phase directory. [Final Git status](verification/final-git-status.txt) includes pre-existing user changes and must not be interpreted as the Phase 1B change list.

## Verification results

- **PASS — unit/contract regressions:** 254 distinct backend tests and five frontend tests; repeated checkpoints are not counted again.
- **PASS — compilation/build/lint:** backend and frontend typechecks, backend production build, scoped backend ESLint on 22 recorded TypeScript paths.
- **PASS — real database integration:** 43 Phase 1B scenarios plus all ten Phase 1A scenarios, MySQL 8.0.41/InnoDB, eight independent Prisma clients. Default isolation REPEATABLE READ; routing/teardown explicitly use local READ COMMITTED.
- **PASS — controlled interleavings:** 37 observed database lock waits; independent-room progress established by a barrier, not elapsed time alone.
- **PASS — actual contention:** deliberately inverted test-only room locks generated a genuine deadlock; actual lock-wait timeout exhaustion rolled back earlier writes. Production locking was not inverted. The InnoDB trace is retained.
- **PASS — injected faults:** audit rollback and post-commit critical routing failure/recovery exercised against the real database; fault injection is distinguished from genuine contention.
- **PASS — preservation:** 37,064 baseline files compared, only 18 intended existing source/spec files changed and two shared source/spec files added. Another 2,567 research and prior-report files remain byte-identical. Routing candidate construction, selector invocation and dependency resolver match baseline source blocks.
- **PASS — cleanup:** fixtures removed, clients disconnected, both disposable databases dropped after identity verification, server stopped and its test data directory removed.
- **SKIPPED / NOT TESTED:** expensive research runs, full research lint, new full frontend build, physical scanner/browser deployment and sustained production load. Known baseline research-lint/Turbopack limitations remain.

Failed and intermediate runs are retained and explained in the regression report. No production database was modified, and preservation does not independently reproduce historical experimental results.

## Remaining risks and Phase 1C readiness

Completion-to-routing crash recovery remains a separate-commit concern. Notifications are in-process/best-effort. Relative reorder has no client version and Float spacing can exhaust. Existing no-show policy remains unchanged and unscheduled. Different visits need not observe identical routing workloads. Application invariants depend on all future writers following the protocol. Deployment constraints, sustained contention, hardware and universal in-flight permission revocation remain unverified. See the severity/evidence/mitigation entries in the risk register.

The verified lifecycle foundation is ready for separately scoped Phase 1C planning. That phase must explicitly decide cancellation/no-show and recovery/API policy where needed. **Phase 1C has not started.**

## Reports and evidence

1. [Lifecycle writer inventory](lifecycle-writer-inventory.md)
2. [Shared locking protocol](shared-locking-protocol.md)
3. [Lifecycle invariants](lifecycle-invariants.md)
4. [Implementation report](implementation-report.md)
5. [Concurrency test report](concurrency-test-report.md)
6. [Regression results](regression-results.md)
7. [Remaining risk register](remaining-risk-register.md)
8. [Final report](phase-1b-final-report.md)

Machine-readable results and execution logs are under [verification](verification/). Final report-link and diff checks are recorded in verification/final-document-check.json and verification/final-diff-check.txt.
