# Phase 1A regression results

Date: 2026-11-25 (Asia/Saigon). **109 distinct backend tests, 5 frontend unit tests, and 10 disposable-MySQL scenarios passed.** Repeated focused runs are not added to the distinct-test count. No benchmark experiment ran.

## Baseline and check-in checks

Commands below run from Backend unless noted. Output is retained under verification/.

| Check | Status | Counts / evidence |
|---|---|---|
| Pre-edit existing service and Phase 0 characterization tests | PASS | 2 suites, 7 tests; baseline-tests.json and baseline-tests.log (2026-11-20). |
| Updated check-in service, Phase 0 regressions, new idempotency suite | PASS | 3 suites, 35 tests; final-focused-tests.json and final-focused-tests.log. |
| Broader backend lifecycle/routing/common regression selection | PASS | 13 suites, 104 tests including the same 35 check-in tests; regression-tests.json/log. |
| Simulator patient-flow caller compatibility | PASS | 1 suite, 5 tests; simulator-contract-tests.json/log. This is a small unit suite, not simulation benchmarking. |
| Disposable MySQL | PASS | 10 scenarios / 33 requests; mysql-tests.json and mysql-tests-final.log. |

Baseline command:

~~~powershell
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath src/modules/check-in/check-in.service.spec.ts src/modules/check-in/check-in.phase0.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-1a/verification/baseline-tests.json
~~~

Final focused command:

~~~powershell
node node_modules/jest/bin/jest.js --runInBand --testPathPattern=modules/check-in --json --outputFile=../docs/architecture-upgrade/phase-1a/verification/final-focused-tests.json
~~~

Backend regression selection:

~~~powershell
node node_modules/jest/bin/jest.js --runInBand --testPathPattern='modules/(check-in|routing|admin-queue|doctor|doctor-assignments|visits|device-auth)/|common/.*spec' --json --outputFile=../docs/architecture-upgrade/phase-1a/verification/regression-tests.json
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath src/modules/simulation/actors/patient-flow-e2e.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-1a/verification/simulator-contract-tests.json
~~~

The matching suites cover production routing strategy/EWT, routing engine, admin queue, doctor lifecycle, doctor assignment, visit lifecycle and common utilities/authorization as present in the repository. A pattern mentioning device-auth does not imply a standalone device-auth suite exists. The scanner controller/version forwarding and transaction-time device checks are covered by the check-in suite.

## TypeScript, build and lint checks

| Command | Status | Evidence |
|---|---|---|
| Backend: node node_modules/typescript/bin/tsc --noEmit | PASS | typecheck-verified.log, exit 0. |
| Backend: node node_modules/@nestjs/cli/bin/nest.js build | PASS | backend-build.log, exit 0. |
| Backend changed-file ESLint selection below | PASS | lint-final.log, exit 0. |
| Frontend: node node_modules/typescript/bin/tsc --noEmit | PASS | frontend-typecheck.log, exit 0. Uses existing generated Next types; no frontend code changed. |
| Frontend: node --experimental-strip-types --test tests/simulation-seconds.test.ts tests/staff-workspace.test.ts | PASS | 5 tests; frontend-unit.log. |
| Full backend lint | SKIPPED in Phase 1A | Phase 0 reported 15 pre-existing research unused-variable errors. Research code was not edited to remove them. |
| Full frontend production/browser/hardware tests | NOT TESTED in Phase 1A | No frontend changes. Phase 0 Webpack/Edge checks passed; default Turbopack worker failure remains a known baseline issue, not reverified or fixed here. |
| Expensive benchmark/research replay | SKIPPED by scope | Historical outputs preserved, not regenerated. |

Changed-file lint command:

~~~powershell
node node_modules/eslint/bin/eslint.js src/modules/check-in/check-in.service.ts src/modules/check-in/check-in.controller.ts src/modules/check-in/check-in.service.spec.ts src/modules/check-in/check-in.phase0.spec.ts src/modules/check-in/check-in.idempotency.spec.ts src/modules/routing/repositories/visit-tokens.repository.ts test/check-in.fixture.ts test/check-in.mysql.ts
~~~

## Real database execution

The identity-guarded disposable server used 127.0.0.1:33371, database hospital_phase1a_test, and its own workspace data directory. Only after checking @@datadir/@@port:

~~~powershell
$env:DATABASE_URL='mysql://root@127.0.0.1:33371/hospital_phase1a_test'
node node_modules/prisma/build/index.js db push --skip-generate
$env:PHASE1A_DATABASE_URL='mysql://root@127.0.0.1:33371/hospital_phase1a_test?connection_limit=2'
node node_modules/ts-node/dist/bin.js test/check-in.mysql.ts
~~~

These are execution records, not instructions to run against a default/shared server. The server directory was initialized with mysqld --no-defaults --initialize-insecure, then started loopback-only with --port=33371 --mysqlx=OFF --skip-log-bin. Root access was limited to this temporary test instance. The harness refused arbitrary URLs/data directories. Fixtures were deleted, all clients disconnected, identity rechecked, the dedicated database dropped, the server shut down and its workspace data directory removed; see [cleanup log](verification/mysql-cleanup.log).

## Failed/intermediate attempts retained

- Initial temporary-directory server failed because the path was not available across execution cells; initial restricted loopback client attempts failed. mysql-server.log, mysql-identity.log, mysql-identity-unrestricted.log retain evidence. Dedicated workspace server and unrestricted loopback access resolved this.
- First schema push failed with a generic schema-engine error; mysql-schema.log. Diagnostic retry passed; mysql-schema-retry.log.
- Initial integration harness failed before fixture creation due to CommonJS default import of node:assert/strict; mysql-tests.log. Namespace import fixed it; final harness passed.
- An intermediate typecheck found a circular inferred fixture type in the new integration harness; typecheck-final.log. Splitting createWorld from fixture tracking resolved it; typecheck-verified.log passed.
- Restricted focused Jest was slow; an unrestricted run was started. Both completed successfully. The final focused run and final MySQL rerun passed after the last production audit-preservation adjustment.
- Final lint and all affected checks passed. No unrelated code was changed to make checks pass.

## Preservation and scope checks

The baseline includes 37,063 source/schema/frontend/benchmark files. verification/preserve.cjs compares SHA-256 against source-before.json and writes preservation-result.json, including any removed files as changed. See that result for the exact bounded set of changes. A separate comparison confirms cancelNoShow is byte-equivalent after newline normalization to its original tracked implementation (scope-check.json). Initial/final Git statuses show the pre-existing dirty tree was retained. No commit or push was performed.

See [concurrency report](concurrency-test-report.md) for the boundary between real database execution, injected faults, unit coverage and untested cross-workflow races.

Final preservation result: PASS. All 37,063 baseline files checked; exactly the three intended production files and two existing check-in specs changed, with one new source spec. No protected research, benchmark, routing/EWT, schema or frontend file changed relative to the dirty-tree baseline. The first sequential checker was stopped after slow progress; bounded eight-reader verification completed successfully (preservation-final.log). New test/ files and documentation sit outside the hashed source roots and are listed explicitly in the final report.
