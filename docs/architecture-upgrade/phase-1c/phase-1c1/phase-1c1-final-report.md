# Phase 1C.1 final design report

2026-11-30, Asia/Saigon. **GO FOR OWNER REVIEW.** This is a design verdict, not implementation, migration, activation or production-readiness approval. Phase 1C.2/1C.3 have not started. All technical recommendations remain PROPOSED and the eighteen owner decisions remain unresolved pending explicit approval.

## Executive assessment

The current Phase 1B transaction foundation supports the approved lifecycle policy, but current enums/timestamps/APIs do not implement it. Visit.startedAt means workflow registration, not examination start. Assignment history supplies actual start/completion evidence. Existing no-show cancels the whole Visit; the proposed production expiration must be separate. Existing workflow advancement already creates durable RoutingQueue work; recovery requires stronger state/retry gates, not an outbox.

Recommend explicit Visit SUSPENDED and assignment EXPIRED, expired step READY behind a central Visit gate, immutable assignment deadlines and a small persisted global configuration. Use DB UTC locked-validation time, strict initial check-in before deadline, and independent QR security/replay validity. Resume is generation-aware and creates pending work atomically; existing routing later issues fresh allocation/QR/deadline. Patient cancellation checks all retained care history; staff cancellation requires explicit scope/permission/reason and no current IN_PROGRESS. No actor may interrupt active care or erase completed history.

Schema proposal adds two enum values, Visit suspendedAt/lifecycleVersion, assignment deadline/expiredAt, RoutingQueue version/attempt timing/indexes and one lifecycle config singleton. Reuse ActivityLog for durable actor/reason/transition history. No schema changes were applied. Recommended legacy policy is once-only transition grace with explicit token exceptions and controlled cutover, subject to owner approval and future migration rehearsal.

Existing canonical lock order remains intact. RoutingQueue/history inherit Visit ownership; config updates form an independent leaf lock domain. No global clinical lock or isolation change. The twenty-two race analyses define both meaningful orders, response/audit semantics and final invariants; they are proposed tests, not experimental successes.

## Evidence and verification

| Evidence class | Result / boundary |
|---|---|
| VERIFIED FROM SOURCE | Independently inspected current check-in, no-show, visits/resolver, routing/queue, doctor, auth/RBAC, audit/config, frontend API/types/status consumers and simulation caller behavior. Source discrepancies documented in audit. |
| VERIFIED FROM SCHEMA | Current model/enum/relations/index/deletion declarations captured in schema-extract.md; actual deployed DDL UNKNOWN. |
| VERIFIED BY EXISTING TEST | Fresh execution: **69 tests passed, zero failed, six suites**, mocked/unit baseline only. No new-policy claim. |
| Prior test evidence reviewed | Phase 1B 43 and Phase 1A ten MySQL scenarios, deadlock/timeouts, 254 backend and five frontend checks remain dated prior evidence; not rerun here. |
| VERIFIED BY NEW READ-ONLY CHECK | Primary manifest: **39,717 existing files unchanged**, no additions in protected roots. Supplemental manifest: **3,110 additional existing files unchanged**, no additions. Total **42,827** disjoint files checked. Git status outside this phase unchanged; documentation/link/coverage checks recorded separately. |
| NOT TESTED | New policy/concurrency, migration/backfill/rollback, multi-instance scheduler, production load, real hardware and deployment. Designed cases are NOT TESTED. No DB connected or business API invoked. |
| UNKNOWN | Actual target legacy history, deployed role grants, schema drift, clock/failover/pool behavior, migration locking and clinical retention governance. |

Primary baseline was captured before document authoring; supplemental baseline expanded protection later to additional pre-existing docs, public assets/scripts/packages and nonclinical AI/UI research artifacts before any edits to those paths (none were made). Generated caches/dependencies and database backups/inventories were excluded from supplemental traversal; no real patient backup was inspected. The earlier Phase 1B before-manifest comparison reports no unexpected protected differences outside its declared changes after excluding generated cache paths. It cannot prove changed files equal an unavailable final-1B hash manifest; current source was reviewed directly.

Existing test command and scope are in [test plan](test-plan.md). [Primary hashes/result](verification/preservation-result.json), [supplemental result](verification/supplemental-result.json), [test summary](verification/existing-test-summary.json), [baseline comparison](verification/phase1b-baseline-comparison.json), [final document check](verification/document-check.json) and [Git scope check](verification/git-scope-check.json) provide machine-readable evidence. No failed application test run occurred in this phase. The first documentation check flagged its own not-yet-written result file; that intermediate output is preserved in verification/document-check-first-attempt.json and the subsequent complete check passed. Initial exploratory reads used several guessed paths that did not exist; source locations were corrected through file discovery, with no resulting edits.

## Design completion gates

PASS below means the **design deliverable** is complete, not its proposed behavior is implemented or tested. Owner-review questions are intentional outputs, not hidden approvals.

| Gate | Result | Evidence |
|---|---|---|
| G01 Prior phases reviewed | PASS | Current audit and prior phase report references |
| G02 Current source/schema inspected | PASS | Audit, schema appendix, source manifest |
| G03 Approved requirements accurate | PASS | Business policy distinguishes approved outcomes from proposed refinements |
| G04 Current machines documented | PASS | Current entity/transition audit and source anchors |
| G05 Proposed machines consistent | PASS | Five Mermaid state machines and common transition contract |
| G06 Deadline precise | PASS | Locked DB-clock sampling, equality, delayed-lock and replay rules |
| G07 Configuration implementable | PASS | Persisted singleton, CAS, range, auth/audit, restart/missing config behavior |
| G08 No-show releases workload, not Visit cancellation | PASS | EXPIRED/SUSPENDED transaction with retained history |
| G09 Suspension blocks automatic routing | PASS | Listener/cron/manual/direct central gate, pending cleanup, workflow-edit exclusion |
| G10 Resume preserves history/dependencies | PASS | READY reconciliation, version fence, separate fresh assignment |
| G11 Cancellation safe/authorized | PASS | All-history patient proof, staff no-IN_PROGRESS, matching runtime rules |
| G12 QR/scanner compatible | PASS | Existing login/check-in success shape/status, independent token replay security |
| G13 Shared locking compatible | PASS | Full lock matrix and independent config domain |
| G14 Required races defined | PASS | R01–R22 with orders, responses/audits/final states and test IDs |
| G15 Schema justified/minimal | PASS | A/B/C comparison, per-field migration risk/rationale and illustrative diff |
| G16 Migration/legacy design | PASS | A/B/C comparison, category table, additive/cutover/rollback sequence |
| G17 Scheduler repeated/multi-instance design | PASS | Bounded candidate hints, per-Visit transaction, idempotency/restart/fairness |
| G18 Existing recovery architecture retained | PASS | Queue audit and conservative central retry/exhaustion/operator design |
| G19 Security/audit defined | PASS | Ownership, explicit scopes, auth linearization, durable flat metadata, metrics |
| G20 Research/simulation isolation | PASS | Both synthetic markers, unchanged legacy actor, explicit future experiment provenance |
| G21 Phase1C.2 plan | PASS | Seven stages, files/dependencies/tests/gates/stop/rollback |
| G22 Phase1C.3 plan | PASS | Five bounded recovery/validation stages and explicit deferrals |
| G23 Future tests/stop conditions | PASS | Unit/DB/security/migration/compatibility/regression matrix, NOT TESTED labels |
| G24 Owner checklist | PASS | O01–O18 recommendations, alternatives/trade-offs/delay/blocking effects |
| G25 Protected files unchanged | PASS | 42,827 disjoint primary/supplemental hashes and Git scope check |
| G26 No unauthorized implementation/DB mutation | PASS | Only new phase documentation/verification artifacts; existing mocked tests; no DB or migration command |

## Decisions, risks and next boundary

Owner review is required for enum/step representation and exact schema; range/clock/equality/delayed requests; QR/deadline consistency; legacy grace/token migration; scheduler activation/synthetic exclusion; nurse/staff scope; historical patient eligibility; resume response semantics; retry exhaustion/operator recovery; completion response semantics and audit/history retention. The checklist supplies concrete recommendations rather than reopening approved business policy.

Migration safety and new concurrency behavior must be demonstrated in disposable databases in later approved phases. Hospital-wide action scope is a deliberate recommendation for this single-hospital demonstration, not existing room/ward authorization. Unknown legacy history must fail closed for patient cancellation. Current consumers require a minimal separately authorized compatibility slice before new states can activate. Strict authorization-through-commit beyond the defined current-read boundary would require a broader RBAC lock design.

Deferred limits remain: unversioned relative reorder, Float spacing, best-effort notifications, full websocket security work, baseline research lint/default Turbopack issues and physical device/deployment verification. No outbox/broker, new PWA/display, indoor navigation, travel-aware routing, expensive experiments, model training, commit or push occurred. EWT/strategy/research source and artifacts are unchanged; that does not promise identical outcomes under a future changed lifecycle policy.

**Stop here.** Review and explicitly approve the technical design and required migration before authorizing Phase 1C.2. Neither a design GO nor an unanswered checklist authorizes implementation.

## Deliverable index

1. [Current lifecycle audit](current-lifecycle-audit.md)
2. [Approved business policy](approved-business-policy.md)
3. [Lifecycle state machines](lifecycle-state-machine-design.md)
4. [Schema design](schema-design.md)
5. [Migration and rollout](migration-and-rollout-plan.md)
6. [Deadline and no-show](deadline-and-no-show-design.md)
7. [Resume and cancellation](resume-and-cancellation-design.md)
8. [API contracts](api-contract-design.md)
9. [Concurrency and locking](concurrency-and-locking-design.md)
10. [Routing recovery](routing-recovery-design.md)
11. [Security and audit](security-and-audit-design.md)
12. [Research preservation](research-preservation-plan.md)
13. [Test plan](test-plan.md)
14. [Phase 1C.2 implementation plan](phase-1c2-implementation-plan.md)
15. [Phase 1C.3 implementation plan](phase-1c3-implementation-plan.md)
16. [Risk register](risk-register.md)
17. [Owner approval checklist](owner-approval-checklist.md)
18. [This final report](phase-1c1-final-report.md)

### Architecture decision records

- [ADR-1C-001 Assignment deadline](adr/ADR-1C-001-assignment-check-in-deadline.md)
- [ADR-1C-002 No-show/suspension](adr/ADR-1C-002-no-show-and-visit-suspension.md)
- [ADR-1C-003 Resume](adr/ADR-1C-003-visit-resume.md)
- [ADR-1C-004 Cancellation authorization](adr/ADR-1C-004-visit-cancellation-authorization.md)
- [ADR-1C-005 Expiration scheduler](adr/ADR-1C-005-production-expiration-scheduler.md)
- [ADR-1C-006 Routing recovery](adr/ADR-1C-006-routing-queue-recovery.md)
- [ADR-1C-007 Migration/legacy handling](adr/ADR-1C-007-schema-migration-and-legacy-assignment-handling.md)
- [ADR-1C-008 Research isolation](adr/ADR-1C-008-research-and-simulation-isolation.md)
- [ADR-1C-009 Patient QR/scanner](adr/ADR-1C-009-patient-qr-and-scanner-compatibility.md)
