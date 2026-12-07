# Phase 1C.2 — thesis validation

Date: 2026-12-01. Scope: graduation-thesis prototype, single backend deployment. Verdict: **THESIS-SCOPE GO**. Essential service-level patient-flow/security/integrity checks passed; no known blocking defect remains in this scope. This report does not claim production readiness.

## Implemented functionality

DB-clock assignment deadlines; device/room-authorized QR check-in and replay; expiration into EXPIRED/SUSPENDED; patient and explicitly authorized nurse resume; patient and authorized staff cancellation; versioned audit receipts; default-off 15-second scheduler; existing frontend status/QR/BFF compatibility. Completed examinations, dependency edges and historical assignments remain intact. Unknown legacy cancellation history remains fail-closed.

Real integration exposed one defect: resume rejected a retained consumed QR from an already completed examination. The guard now accepts that historical receipt while continuing to reject active allocations, physical claims and usable stale QR. The full disposable suite and a dedicated unit regression passed after the fix.

## Migration verification

PASS: two new, identity-verified disposable databases ran the official Prisma history (12 completed migrations each). One started empty; one ran the pre-1C history, retained a patient record, then applied the official lifecycle migration through history. Flags defaulted OFF and retained data was unchanged. Existing successful ten-category additive preservation evidence was reused. Manually migrated earlier databases were not reapplied.

PASS: valid, expired, short-lived and missing QR preparation; explicit replacement/cohort deferral; once-only 600-second grace and immutable repeat receipt; Visit and Patient synthetic markers; rollback. No missing clinical history was certified.

Evidence: [migration result](verification/thesis-migrations-result.json), migration logs beside it, [earlier ten-category evidence](verification/additive-migration-result.json).

## Real MySQL integration and concurrency

PASS: [26 focused scenarios](verification/thesis-mysql-result.json), using eight independent Prisma clients on MySQL 8.0.41 / loopback33372 / serverID13202 / workspace-owned data directory. Scenarios cover registered two-examination completion, next allocation, scanner authorization/duplicate/security expiry/replay after deadline, expiration/workload/QR release, suspension routing exclusion, patient/nurse resume, fresh allocation, stale generations, cancellation/history/authorization, mandatory-audit rollback, legacy cases and single-instance scheduler behavior.

PASS: held-Visit-lock interleavings for check-in versus expiration (including timely-scan success), duplicate check-in, duplicate resume, resume versus cancellation, and doctor start versus cancellation. State/queue/runtime/dependency and one-active-assignment invariants were checked. Deadline before/equality/after cases use an injected transaction-clock result while all state and row locking use real MySQL; production clocks were not changed.

PASS: [10 existing Phase 1A scenarios](verification/thesis-prior-1a.json) and [16 affected Phase 1B A–H scenarios](verification/thesis-prior-1b.json), adapted in memory to the verified disposable endpoint and separate evidence paths. Original harnesses/evidence remain intact. The reused 1B lock-wait observer was replaced with bounded held-lock barriers. Automatic approval review rejected a global PROCESS/performance-schema privilege grant; no grant was executed and verification completed with existing privileges.

## Regression, build and compatibility

- PASS: 14 focused Jest suites / 129 tests in the regression batch; [results](verification/thesis-jest.json). After the resume fix, its affected suite passed all21 tests, including the new completed-history regression: [post-fix results](verification/thesis-post-fix-jest.json). Counts overlap.
- PASS: backend `tsc --noEmit` and `nest build`, including after the source fix.
- PASS: frontend `next typegen`, `tsc --noEmit`, and `next build --webpack` (31 routes). The sandbox attempt failed with filesystem EPERM; the supported host-access Webpack execution passed.
- PASS: scoped backend and frontend ESLint. Patient QR projection cases passed; status maps, typed clients, additive error codes and BFF no-store forwarding compiled successfully.
- No new scanner interface, PWA, routing algorithm, navigation or AI feature was added.

## Preservation, limitations and next milestone

PASS: [targeted preservation comparison](verification/thesis-research-preservation.json) found2093 research/simulation source, configuration, summary and result-metadata files unchanged against existing baselines. Compressed trajectories, model weights, binary/rendered artifacts and installed dependencies were not rehashed; earlier preservation evidence was reused, and no research artifacts were written or experiments rerun. [Cleanup](verification/thesis-disposable-cleanup.json) verified both thesis databases OFF and stopped the workspace-owned MySQL process. The application database was never connected to or migrated. Only the new disposable test schemas were temporarily enabled, and their flags were restored OFF. No commit/push or implicit application permission grant occurred.

No blocking patient-flow defect is currently known. Intentional limitations: unknown legacy history cannot use patient cancellation; use fresh demo Visits. Existing doctor postcommit routing-error response behavior remains unchanged, with durable pending work; its refinement belongs to Phase1C.3. No three-device browser/camera demonstration has been claimed.

Deferred by the owner: multi-instance/distributed scheduler verification, production-scale load, failover, enterprise recovery tooling and full Phase1C.3. The next milestone is **Three-device End-to-End Patient Flow Demo**; this task does not start it.

## Local demo setup — instructions only, not executed

Use Node22+, installed dependencies, MySQL8, a configured patient Firebase/test-phone project, staff/patient/device JWT secrets, and the existing room-scanner API client. Two phones and the laptop must share a reachable network. Camera/phone-auth browser requirements, LAN firewall rules and HTTPS are prerequisites to check during the next milestone.

From the repository root, enter `Backend`; back up the owner's existing local development database **before any later migration**:

```powershell
powershell -NoProfile -File .\scripts\database\backup.ps1
```

The script reads the intended URL from the environment or `Backend/.env`, creates a dump and verification metadata. Verify its target and retain the output. This task did not run that command.

Recommended: create a separate empty `smart_hospital_demo` database using the owner's local MySQL account. Keep the original database unchanged. Put that demo URL in `Backend/.env` and clear any stale shell DATABASE_URL override. The following block starts at the repository root. Do not reuse the disposable validation databases as the demonstration data set.

```powershell
Set-Location Backend
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
node node_modules/prisma/build/index.js migrate deploy
node node_modules/prisma/build/index.js generate
```

Verify the target and defaults using a MySQL login path configured by the owner (substitute the actual database/account):

```powershell
mysql_config_editor set --login-path=thesis-demo --host=127.0.0.1 --port=3306 --user=DEMO_DB_USER --password
mysql --login-path=thesis-demo --database=smart_hospital_demo --execute="SELECT DATABASE(); SELECT * FROM lifecycle_policy_config;"
```

Create the demo staff, active room/scanner and confirmed active doctor duty using existing administration/auth flows. Configure a two-step dependent service. Set `ROUTING_QR_EXPIRES_IN_SECONDS=1800` (the existing default) and keep the persisted deadline600 seconds unless explicitly changed. Use fresh patient registrations/Visits **after enabling the policy** so complete-history creation evidence exists. Do not import unknown legacy Visits or mark their history verified. If choosing an existing database instead, quiesce scans/allocations and explicitly review each legacy cohort through `prepareLegacyAssignment`; unresolved/short/missing QR cohorts must be replaced with notice or deferred, never silently activated.

For a selected demo nurse account, explicitly grant through existing RBAC administration: effective NURSE role, plus `visits.resume.hospital`, `visits.cancel.hospital`, and `visits.lifecycle.read.hospital`. Use a dedicated permission role assigned only to that account; do not grant these permissions to all nurses. A configuration administrator separately needs effective ADMIN plus `lifecycle.config.read` / `lifecycle.config.manage`. No mutation permission is automatic.

Before enabling, this query must return0; resolve or defer existing active assignments rather than rewriting their deadlines:

```sql
SELECT COUNT(*) AS unprepared
FROM visit_assignments a
JOIN visit_steps s ON s.id=a.visit_step_id
JOIN visits v ON v.id=s.visit_id JOIN patients p ON p.id=v.patient_id
LEFT JOIN visit_tokens t ON t.visit_assignment_id=a.id
WHERE a.status='WAITING' AND v.simulation_run_id IS NULL AND p.simulation_run_id IS NULL
AND (a.check_in_deadline_at IS NULL OR t.id IS NULL OR t.expires_at<a.check_in_deadline_at);
```

Only after checking the **demo** target, permissions and QR compatibility, explicitly enable its persisted flags:

```powershell
mysql --login-path=thesis-demo --database=smart_hospital_demo --execute="UPDATE lifecycle_policy_config SET policy_enabled=1,expiration_scheduler_enabled=1,updated_at=UTC_TIMESTAMP(3) WHERE id=1; SELECT * FROM lifecycle_policy_config;"
```

Start the existing applications in separate terminals from their directories:

```powershell
# Backend: PORT=3000; retain the configured JWT/Firebase values.
npm run start:dev
# Frontend: BACKEND_INTERNAL_URL=http://127.0.0.1:3000
# NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL must use the laptop's reachable LAN address.
# Configure backend CORS_ORIGINS for the actual frontend origins.
npm run dev -- --hostname 0.0.0.0
```

Frontend uses port3001. Register a fresh patient Visit, display its patient QR, authenticate the existing room scanner with `/device-auth/login`, and submit `{token}` to `/check-in`. Keep its existing device-auth contract and201 success response. Do not substitute a staff or patient JWT for device authentication.

To disable the policy later on the demo database:

```powershell
mysql --login-path=thesis-demo --database=smart_hospital_demo --execute="UPDATE lifecycle_policy_config SET expiration_scheduler_enabled=0,policy_enabled=0,updated_at=UTC_TIMESTAMP(3) WHERE id=1;"
```

Disablement stops the worker/new policy allocation. Already issued deadlines remain enforced, completed history remains intact, and existing suspended Visits are not automatically resumed. Quiesce/reconcile the demo before disabling if a suspended Visit still needs a resume command.

## Reusing the executable verification

The new harnesses live in Backend/test/phase1c2-thesis.mysql.ts, phase1c2-thesis-migrations.cjs and phase1c2-prior-regressions.cjs. The first reuses existing repository/service fixture patterns; the prior-regression adapter compiles the original scenarios in memory and never rewrites their source/evidence. The local ignored artifacts/phase1c2-thesis-credentials.json is required; it is not a deploy credential. A rerun must first restart only the workspace disposable server with port33372, serverID13202, loopback binding, and artifacts/phase1c2-mysql as datadir. Every harness verifies these values, its fixed database and dedicated account before writes. The lifecycle harness clears only its newly created hospital_phase1c2_thesis_fresh schema before recreating fixtures; do not retarget it.

From Backend, with that isolated server running:

```powershell
node -r ts-node/register/transpile-only test/phase1c2-thesis.mysql.ts
node test/phase1c2-prior-regressions.cjs 1a
node test/phase1c2-prior-regressions.cjs 1b
```

The migration runner is a first-run fresh/pre-1C rehearsal: provision new empty test schemas/account before rerunning it. Do not rerun its legacy insert against the existing migrated upgrade schema; reuse the saved successful evidence instead. Shut down the verified disposable server after any future rerun. All validation sources, generated metadata and evidence remain local; nothing was committed or pushed.
