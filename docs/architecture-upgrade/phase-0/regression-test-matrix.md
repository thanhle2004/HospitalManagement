# Regression inventory and execution results

Execution date: 2026-11-19, Windows PowerShell, Node v22.13.1, npm 10.9.2, existing installed dependencies. Final review: 2026-11-20. No dependency installation, snapshots updated, real business API calls, database migrations/seeds/resets, or large experiments. All PASS claims below are **VERIFIED (executed test/command)**; test scope and limitations are explicit.

## Safety review

Reviewed package scripts, Jest config, selected tests and Playwright config before running. Jest HTTP harness constructs a local Nest app with fake services/actors; it does not import the real AppModule/DB. The initial Jest command excludes the simulation tree. Focused simulation tests use small in-memory scenarios (not the default 900-run experiment). AI lab process/model tests and broad research suites were excluded to avoid subprocess/artifact side effects and costly runs. Browser tests mock session/business APIs and launch only a local Next production server.

`Backend/scripts/e2e/run-isolated-system-test.ts` invokes `prisma migrate reset --force`; it requires a distinct `_e2e`/`_test` URL. No disposable database was established or supplied, and no E2E_DATABASE_URL was present in the inspected process. A local MySQL executable is not proof that its database is disposable. This runner was **SKIPPED**, and no database was connected for this audit.

## Executed commands

Commands run from Backend or Frontend as indicated. Standard output/error is retained under [verification](verification/). A command with zero tests (build/lint/typecheck) has count N/A.

| Group / command | Environment | Count | Result / evidence |
|---|---|---:|---|
| Backend: `npm run typecheck` | Sandbox; `tsc --noEmit` | N/A | PASS, [log](verification/backend-typecheck.log). |
| Backend: `npm run build` | Sandbox; Nest production build | N/A | PASS, [log](verification/backend-build.log). No server started. |
| Backend: `npm run lint` | Sandbox, no autofix | N/A | FAIL: 15 existing unused-variable errors, [log](verification/backend-lint.log). Source defects in research lint, not an environmental test failure. |
| Backend: `npx --no-install jest --runInBand --testPathIgnorePatterns=modules/simulation --json --outputFile=../docs/architecture-upgrade/phase-0/verification/backend-tests.json` | Sandbox, mocked repositories/HTTP | 185 / 29 suites | Initial FAIL: 174 passed, 11 failed with loopback `connect EACCES`; [JSON](verification/backend-tests.json), [log](verification/backend-tests.log). |
| Backend: `node node_modules/jest/bin/jest.js --runInBand --runTestsByPath src/contract-harness/critical-staff-api.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-0/verification/staff-http-tests.json` | Unrestricted loopback, fake services only | 11 / 1 suite | PASS; resolves the 11 environmental failures above, [JSON](verification/staff-http-tests.json), [log](verification/staff-http-tests.log). Does not validate live JWT/database behavior. |
| Backend: focused Jest command below | Sandbox, mocked/pure | 80 / 6 suites | PASS, [JSON](verification/focused-tests.json), [log](verification/focused-tests.log). Includes 4 new tests. |
| Backend: `node node_modules/eslint/bin/eslint.js src/modules/check-in/check-in.phase0.spec.ts` | Sandbox, no autofix | N/A | PASS, [log](verification/new-test-lint.log). |
| Frontend: `npm run typecheck` | Sandbox; Next typegen + tsc | N/A | PASS, [log](verification/frontend-typecheck.log). |
| Frontend: `npm run lint` | Sandbox, no autofix | N/A | PASS, [log](verification/frontend-lint.log). |
| Frontend: `npm run test:unit` | Node built-in tests | 5 | PASS, [log](verification/frontend-unit.log). Script selects simulation-seconds and staff-workspace only, not all files in tests/. |
| Frontend: `npm run test:pwa` | Node VM/mock Fetch/Cache | 4 | PASS, [log](verification/pwa-unit.log). |
| Frontend: `npm run build` | Sandbox, Turbopack | N/A | FAIL: CSS/PostCSS Node worker exited before connection, [log](verification/frontend-build-turbopack.log). |
| Frontend: `npm run build -- --webpack` | Sandbox | N/A | FAIL; output still identified Turbopack, so this is not counted as a Webpack build, [log](verification/frontend-build-webpack.log). |
| Frontend: `node node_modules/next/dist/bin/next build --webpack` | Sandbox | N/A | FAIL after successful compile/typecheck: mkdir EPERM during prerender, [log](verification/frontend-build-webpack-direct.log). |
| Same direct Webpack command | Unrestricted generated-file access | N/A | PASS: 31 static pages generated, [log](verification/frontend-build-webpack-unrestricted.log). |
| Frontend: browser command below | Unrestricted local server; default bundled Chromium | 11 | FAIL at browser launch: bundled executable missing, [log](verification/pwa-browser.log). Application assertions not verified by this attempt. |
| Same browser command with `$env:PWA_BROWSER_CHANNEL = 'msedge'` and separate output directory | Installed Edge, headless isolated profiles, mocked APIs | 11 | PASS: 7 PWA + 4 staff, [log](verification/pwa-browser-edge.log). Test project label remains chromium; actual channel is Edge. No physical-device claim. |
| Frontend: `node node_modules/next/dist/bin/next build` | Unrestricted process/filesystem access | N/A | FAIL: same Turbopack worker issue, [log](verification/frontend-build-turbopack-unrestricted.log). Cause remains UNKNOWN; not explained solely by sandbox restrictions. |

Focused command (Backend):

```powershell
node node_modules/jest/bin/jest.js --runInBand --cacheDirectory ../docs/architecture-upgrade/phase-0/verification/jest-cache --runTestsByPath src/modules/check-in/check-in.phase0.spec.ts src/modules/simulation/engine/rng.spec.ts src/modules/simulation/engine/event-scheduler.spec.ts src/modules/simulation/engine/simulation-clock.spec.ts src/modules/simulation/benchmark/benchmark.spec.ts src/modules/simulation/benchmark/benchmark-experiment.spec.ts --json --outputFile=../docs/architecture-upgrade/phase-0/verification/focused-tests.json
```

Jest resolves its relative cache directory against its rootDir (`Backend/src`), producing disposable cache under `Backend/docs/...`; this generated cache is not a report or research artifact and is removed during cleanup.

Browser command (Frontend):

```powershell
node node_modules/@playwright/test/cli.js test --config playwright.pwa.config.ts --output ../docs/architecture-upgrade/phase-0/verification/browser-results
# Successful retry used PWA_BROWSER_CHANNEL=msedge and browser-edge-results.
```

**Final distinct-test total: 285 passed** = 265 Backend (185 initial cases including the 11 successful retries + 80 focused) + 5 frontend unit + 4 worker + 11 browser. Retries are not added twice. This does not mean the full repository test suite, production deployment, or database race suite passed.

## Coverage inventory

All inventory entries are **VERIFIED (source inspection)**. Counts refer to executed cases where stated; presence of a test is not proof of full coverage. Complete file list is in [source inventory](verification/source-inventory.md).

| Concern | Existing coverage / executed cases | Remaining gap |
|---|---|---|
| Routing/EWT/ties | routing-engine 8, routing-strategy 22, rooms.repository 1 | Actual concurrent Visit locks, inter-Visit workload snapshots, disabled room/doctor/scanner during transaction. |
| Workflow dependencies | visits.service 5, graph.util 15 | Database completion/skip/ad-hoc races, complete clinical journey. |
| Assignment uniqueness | Routing duplicate-trigger unit test and terminal-state tests | No actual competing connections / database constraint validation. |
| QR/queue insertion | check-in.service 3: valid scan, simulated per-room lock, no-show cleanup; new 4 failure cases | Conditional consumption, same-assignment simultaneous requests, cancellation/reorder race. |
| Queue reorder | admin-queue 2: disallow in-progress, update/audit path | Concurrent appends/reorders, Float precision, audit-after-update failure. |
| Doctor start/completion | doctor.service 6: duty, runtime claim, dependency event, CAS retry/exhaustion | MySQL CAS correctness, duplicate start/complete, arbitrary queue selection, lost response. |
| Visit completion | Resolver implementation inspected; mocked doctor/dependency tests | End-to-end all-step completion and cancellation against disposable DB NOT TESTED. |
| Authentication/authorization | auth 8; patient-auth 9; token-version 5; Firebase 5; RBAC 11; guards 6; authorization matrix 13; HTTP harness 11; related users/patients/OTP/rate limit tests | Real provider/SMS delivery, live session lifecycle, deployed role grants, cross-instance refresh. |
| PWA | Worker 4; PWA browser 7: session/QR/logout mock, manifest/icons/scope, installability, offline cache, iOS/standalone/prompt emulation | Real iOS/Android install/camera/suspend/resume; HTTP proxy/cache chain; actual room scanning not implemented. |
| Staff frontend | 4 browser workspace cases; selected unit workspace helpers | Nurse workspace absent; nurse touch/accessibility workflow not tested. |
| Realtime | General gateway source inspected; simulation-specific suites inventoried | No dedicated general RealtimeGateway spec found; revocation/reconnect/room-scope/multi-instance tests missing. |
| Simulation determinism/statistics | RNG 17, scheduler 11, clock 17, benchmark 24, experiment 7 | Full historical replay, production-service simulator concurrency, travel model, learned checkpoints NOT TESTED. |

## New tests and known defects

`Backend/src/modules/check-in/check-in.phase0.spec.ts` adds four isolated tests: used token returns 409 without queue mutation; expired token rejects; wrong room returns 403; heartbeat failure rejects **after the transaction callback resolved** and suppresses events. The last test passes by characterizing a known defect (R02), not by asserting desirable behavior. It does not emulate database rollback/commit internals. No production code was modified to make tests pass.

## Explicitly unexecuted groups

- **SKIPPED**: database integration/reset runner — no confirmed disposable environment. All eight concurrency scenarios in lifecycle report remain database-runtime UNKNOWN.
- **NOT TESTED**: physical iOS/Android devices, native install, camera access and external indoor navigation.
- **SKIPPED**: large benchmark/training suites, checkpoint readiness probes, research pipelines that can write artifacts, live AI-lab API verification.
- **NOT TESTED**: production business APIs and real patient data, deployed migration drift, production headers/TLS/network behavior.

Failure handling: environment-only failures were retained and retried narrowly where safe; passing retries are labeled separately. Backend lint and default Turbopack failures remain open. No snapshots or benchmark expected outputs were silently changed.
