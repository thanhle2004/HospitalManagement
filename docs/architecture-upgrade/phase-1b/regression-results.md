# Phase 1B regression and preservation results

Date: 2026-11-26 (Asia/Saigon). **254 distinct backend tests PASS; five frontend unit tests PASS; 43 Phase 1B and ten Phase 1A real-MySQL scenarios PASS.** Repeated runs are not added to distinct totals. [Deduplicated test summary](verification/distinct-test-results.json) merges by suite path and full test name, using the latest affected-suite result.

## Baseline checks

Before production implementation, Git status and SHA-256 baseline were captured, including completed Phase 1A. The baseline regression selection passed 104 tests in 13 suites. [Initial status](verification/initial-git-status.txt), [source hashes](verification/source-before.json), [baseline test JSON](verification/baseline-tests.json).

Backend command:

~~~powershell
node node_modules/jest/bin/jest.js --runInBand --testPathPattern='modules/(check-in|routing|admin-queue|doctor|doctor-assignments|visits)/|common/.*spec' --json --outputFile=../docs/architecture-upgrade/phase-1b/verification/baseline-tests.json
~~~

## Backend regression checks

| Check | Status | Counts / evidence |
|---|---|---|
| Shared-helper Phase 1A check-in checkpoint | PASS | 35 tests / 3 suites; shared-checkin-tests.json/log. |
| Admin transaction checkpoint | PASS | 6 tests initially; admin-tests-fixed.json/log. Latest suite adds notification failure. |
| Doctor/shift checkpoint | PASS | 13 tests / 2 suites; doctor-tests-fixed.json/log. |
| Cancellation/routing/visits checkpoint | PASS | 70 tests / 6 suites; stage4-tests.json/log. |
| Broad non-simulation backend regression | PASS | 231 tests / 32 suites; backend-regressions.json/log. Includes auth/RBAC, local mocked HTTP contract, routing/strategy, check-in, queue, doctor, visits, transaction helper and migration characterization. |
| Simulation fixture and actor compatibility | PASS | 21 tests / 2 suites; simulation-tests-final.json/log. No experiments or benchmark runner invoked. |
| Final doctor/admin notification regressions | PASS | 20 tests / 2 suites; notification-regressions.json/log. Adds two tests to the broad distinct total. |
| Backend TypeScript | PASS | backend-typecheck.log, exit 0. |
| Backend production build | PASS | backend-build.log, exit 0. |
| Scoped ESLint | PASS | scoped-lint-final.log, exit 0; exact 22 TypeScript paths in changed-code-files.json. |

Backend commands:

~~~powershell
node node_modules/jest/bin/jest.js --runInBand --testPathIgnorePatterns=modules/simulation --json --outputFile=../docs/architecture-upgrade/phase-1b/verification/backend-regressions.json
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath src/modules/simulation/fixtures/simulation-fixtures.service.spec.ts src/modules/simulation/actors/patient-flow-e2e.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-1b/verification/simulation-tests-final.json
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath src/modules/doctor/doctor.service.spec.ts src/modules/admin-queue/admin-queue.service.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-1b/verification/notification-regressions.json
node node_modules/typescript/bin/tsc --noEmit
node node_modules/@nestjs/cli/bin/nest.js build
# ESLint receives each Backend-relative path from verification/changed-code-files.json:
node node_modules/eslint/bin/eslint.js <the recorded changed TypeScript paths>
~~~

The lint selection was derived by comparing current Backend/src files with the captured baseline, then adding the two affected integration harnesses. This avoids including unrelated pre-existing research modifications from a raw HEAD diff. Exact paths are machine-readable; there were no lint fixes to protected research.

## Real database checks

| Check | Status | Evidence |
|---|---|---|
| Phase 1A compatibility | PASS | Ten scenarios / 33 service calls; phase1a-mysql-tests.json/log. |
| Phase 1B cross-module lifecycle | PASS | 43 scenarios, eight clients; lifecycle-mysql-tests.json and lifecycle-mysql-tests-complete.log. |
| Deterministic blocked operation ordering | PASS | 37 cases observed actual MySQL data_lock_waits; independent-room progress separately established before barrier release. |
| Genuine InnoDB deadlock | PASS | P2034 victim, whole-transaction retry; mysql-deadlock.txt and contention array in JSON. |
| Actual MySQL lock-wait timeout exhaustion | PASS | Three P2010/1205 failures, controlled 503, no partial writes. |
| Clinical reassignment / full queue replacement | NOT APPLICABLE | No implemented production commands; source inventory documents absence. Scanner relocation is tested separately. |
| Disposal | PASS | Synthetic fixtures removed, clients disconnected, both databases dropped after identity check, server stopped and data directory removed; mysql-cleanup.log. |

Commands from Backend, only after verifying the dedicated loopback server identity:

~~~powershell
$env:DATABASE_URL='mysql://root@127.0.0.1:33371/hospital_phase1b_test'
node node_modules/prisma/build/index.js db push --skip-generate
$env:PHASE1B_DATABASE_URL='mysql://root@127.0.0.1:33371/hospital_phase1b_test?connection_limit=2'
node node_modules/ts-node/dist/bin.js test/lifecycle.mysql.ts
# Separate fresh Phase 1A database on the same verified disposable instance:
$env:PHASE1A_DATABASE_URL='mysql://root@127.0.0.1:33371/hospital_phase1a_test?connection_limit=2'
$env:PHASE1A_REPORT_PHASE='1b'
node node_modules/ts-node/dist/bin.js test/check-in.mysql.ts
~~~

The Phase 1A database was also created from the unchanged schema. These commands record an isolated execution, not permission to target a default/shared database. [Concurrency report](concurrency-test-report.md) details guards, synchronization and fault classification.

## Frontend checks

| Command (Frontend directory) | Status | Evidence |
|---|---|---|
| node node_modules/typescript/bin/tsc --noEmit | PASS | frontend-typecheck.log, exit 0. Existing generated Next types used. |
| node --experimental-strip-types --test tests/simulation-seconds.test.ts tests/staff-workspace.test.ts | PASS | Five tests; frontend-unit.log. |
| Full frontend build/browser/native scanner | NOT TESTED in Phase 1B | No frontend edits. Known baseline Turbopack failure and physical-device gap remain. |

## Failed and intermediate attempts

- A baseline reproduction file was initially written relative to the wrong working directory; no intended source file changed. Corrected baseline reproduction then demonstrated the old audit-after-mutation failure with actual service/mocked repository.
- Initial admin checkpoint ran old constructor mocks after a test-file write-path error; admin-tests.log records the failure. Transaction-aware fixtures fixed it; admin-tests-fixed.log passed.
- Doctor test initially expected the wrong ready-event name; doctor-tests.log failed one assertion. The production event name was unchanged. Corrected test passed in doctor-tests-fixed.log and final broad/focused runs.
- Simulation test initially omitted the new queryRaw delegate in one custom transaction stub; simulation-tests.log records 20 passing/one failing. The completed stub passed all 21 tests in simulation-tests-final.log.
- First Phase 1B schema push returned a generic schema-engine error; mysql-schema-1b.log retained. Diagnostic retry succeeded (mysql-schema-1b-retry.log).
- First lifecycle harness compilation failed on an untyped test proxy callback, before database scenarios (lifecycle-mysql-tests.log). Corrected harness passed the initial scenario set (attempt2 log).
- Expanded run passed lifecycle cases but failed capturing SHOW ENGINE output by its CLI column heading; Prisma used f0/f1/f2. Original log/JSON retained. Corrected final complete run passed all 43 cases and saved the actual InnoDB trace.

## Research and source preservation

PASS: 37,064 baseline files compared under Backend/src, Backend/prisma, Frontend/src and docs/benchmark-results. Exactly 18 intended existing lifecycle/test files changed; two new shared-infrastructure source/test files were added. See [preservation result](verification/preservation-result.json). The integration harnesses and baseline reproduction file live outside those hash roots and are listed separately in the final report.

PASS: an additional 2,567 pre-existing Python research/artifact and Phase 0/1A report/evidence files are byte-identical; [extra result](verification/protected-extra-result.json). Generated Python caches were excluded, and no Python research was executed. No archived result was regenerated.

PASS: routing candidate construction, strategy/selector invocation and dependency resolver source blocks match their baseline; [semantic comparison](verification/semantics-preservation.json). The original routing source matches the captured baseline hash used for this comparison. Workload repository, strategy implementations, schema/migrations and frontend sources are unchanged. Real Phase 1A tests also confirm WAITING→CHECKED_IN workload neutrality.

Root verification commands:

~~~powershell
node docs/architecture-upgrade/phase-1b/verification/preserve.cjs
node docs/architecture-upgrade/phase-1b/verification/verify-extra.cjs
~~~

SKIPPED: expensive benchmarks/training, full research lint and deployment tests. Phase 0's pre-existing research lint errors and default frontend Turbopack issue were not silently repaired or claimed fixed. File preservation does not independently reproduce historical experimental findings.
