# Phase 3 — pre-reset review

Status: **AWAITING OWNER AUTHORIZATION / DATA CLASSIFICATION**. No reset, migration, seed application, lifecycle activation or Firebase mutation has been executed. Existing thesis/research documentation and routing/application behavior are unchanged. This new report records preparation only.

## Verified database identity

| Item | Verified value |
|---|---|
| Configuration source | `Backend/.env`; no process DATABASE_URL override |
| Endpoint | `localhost:3306` (explicit TCP) |
| Schema | `hospital_management` |
| Server | `ChillingCat`, MySQL 8.0.41, server ID 1 |
| Server UUID | `c52c5602-ee86-11ef-9cba-60e32bf0b143` |
| Local service | Windows `MySQL80`, local MySQL Server 8.0 executable |
| Data directory | `C:\ProgramData\MySQL\MySQL Server 8.0\Data\` |
| Connected account | `root@localhost` (password not logged) |

The endpoint is loopback and the service/data directory are local. The owner identifies this application as development. No application Node server was running during the inspection. Root is privileged: any later reset must recheck UUID, host, port and schema immediately before execution and name only this schema. Do not reset other schemas or the MySQL data directory.

## Deletion scope and data hold

Reset would replace all **34 tables** and their data in this schema, including:

| Group | Exact current counts |
|---|---|
| Patients and Visits | 124 patients; 120 Visits |
| Visit operation | 720 steps; 720 assignments; 720 QR tokens; 44 physical queue entries; 720 check-in logs |
| Staff/authentication | 47 users; 47 profiles; 45 duties; 60 staff refresh tokens; 1 expired/revoked patient session; 0 OTPs |
| Master configuration | 12 services; 54 service steps; 40 dependency edges; 15 room types; 31 rooms; 15 runtime rows; 57 devices; 2 patient types |
| Authorization/audit | 7 roles; 20 permissions; 25 role-permission links; 47 user-role links; 23 audit rows |
| Simulation history | 3 runs; 18,315 events; 726 routing decisions; 1,873 violations |
| Other | 12 migration-history rows; no routing queue, visit-step dependency or simulation-room-lease rows |

120 patients have simulation-run markers. Four have no simulation marker: three match known seed fixtures; the fourth contained identity/address fields and an expired/revoked local session. Its name, patient UUID and phone details are omitted from this public report. At pre-reset review, owner classification was required; the owner subsequently confirmed that it was disposable development/test data and explicitly authorized the reset recorded in the execution report. The private inventory and preserved SQL backup retain the original evidence outside Git.

Private exact table counts and local phone mappings are in ignored `artifacts/phase3-preparation/private-inventory.json`. The inventory is read-only SQL; it does not run the backend or scheduler.

## Backup and restoration

- Complete `mysqldump` succeeded with single-transaction/quick, schema and data, routines, triggers, events, binary-safe hex data, utf8mb4, no tablespaces and GTID purging disabled. All current base tables are InnoDB; no routines/triggers/events were present.
- File: `artifacts/phase3-preparation/pre-reset-20261206-103341.sql` (UTC timestamp; created 17:33 on 6 December 2026, Asia/Saigon).
- Size: **4,260,622 bytes**. SHA-256: `5E5D48370BD7821483762FC2FCBF353286AC77FDD1D0B27AAD29B59FE87C8F61`.
- Verified non-empty file, matching checksum, 34 CREATE TABLE statements and dump completion marker. Server UUID was rechecked after export. A subsequent inventory has the same counts. No restore rehearsal was executed because it would create/mutate a database.
- Identity, checksum and counts: `artifacts/phase3-preparation/backup-manifest.json`. Backup/private manifests are covered by the existing `artifacts/` Git ignore rule. No backup content or password was printed or committed.

Restoration is a separate destructive action requiring explicit authorization. Stop backend/scheduler first; reverify the destination identity and backup checksum. Use an empty, explicitly authorized destination schema. For an exact rollback to the original state, clear/recreate **only** the verified `hospital_management` schema first; this avoids leaving new lifecycle tables absent from the old dump. Do not run migrations before importing this backup.

Open the MySQL client against the verified destination using an interactive password prompt (never a password in command arguments):

```powershell
mysql --host=localhost --port=3306 --user=root --password --default-character-set=utf8mb4 hospital_management
```

In that client, verify `SELECT DATABASE(), @@hostname, @@port, @@server_uuid;`, then use the client's `source` command to import the absolute backup filename above. Use MySQL Workbench's SQL dump import if filename spacing makes the client command inconvenient. After import, verify the 34 tables/counts and migration history against the manifest. Restore the matching pre-reset code/schema state, or separately authorize bringing that restored database forward; the current application expects the missing lifecycle migration. The dump does not back up MySQL instance accounts/grants, Firebase or filesystem artifacts.

## Research/configuration preservation

The SQL backup retains all three database simulation runs, their configuration, summaries, events and routing history. They are `Chạy nền (ASAP)` (STOPPED), `Test` (FAILED), and `Routing - Khám định kỳ` (COMPLETED). Reset would remove their live UI history/deep links. Owner approval must explicitly include their deletion from the live database, accepting the SQL archive as their preservation copy, or require a different retention plan.

Focused source inspection found benchmark/model history served from repository `docs/`, `research_rl/artifacts/` and ignored `artifacts/ai-routing-lab/`, rather than these three database runs. No references to the three run UUIDs were found in the searched repository documentation, research source/JSON or scripts. This is a scoped dependency check, not a universal proof that no external consumer uses a database ID. No benchmark, model, research artifact, existing thesis document or AI experiment was modified/run. The old roles, devices, room/service configuration and local auth mappings are recoverable from the SQL backup; reset will replace their IDs and invalidate their current sessions/device secrets.

## Migration and lifecycle status

There are **11 successfully applied migrations**, plus one rolled-back RBAC attempt, giving 12 history rows. All successful checksums match repository history. The official `20261201080000_lifecycle_policy` migration is pending. Its table/configuration are absent, so the current application is not yet ready for a lifecycle demonstration. No migration or Prisma client generation was run against this target during preparation.

After reset authorization: use only the verified target, apply the full official migration history, generate Prisma Client, then verify migration status and schema compatibility before seeding. Do not use db push or migration-history shortcuts. Official lifecycle defaults are both flags OFF and a 600-second deadline. Configured QR TTL is 1800 seconds, compatible with that deadline. The current 720 legacy assignments are not certified prepared; reset removes them. The clean seed creates none, so the unprepared-assignment count must be verified as zero after reset. **Activation of both lifecycle flags remains a separate explicit owner approval**, not implied by reset approval.

## Prepared clean seed and account/room reference

`Backend/prisma/seed-demo.ts` is a separate entry point; the existing seed remains unchanged. Default execution prints an offline plan without connecting to MySQL. `--apply` is not run. Applying requires the exact backed-up schema/server identity, a matching backup checksum, a clean migrated database, and default OFF lifecycle configuration. It refuses to overwrite populated master/operational tables. Random passwords/device secrets will be saved only to ignored `artifacts/phase3-preparation/private-demo-accounts.json`; none exist yet. Do not rerun or remove its safety checks to repair a failed seed—inspect the transaction and credential file first.

Planned master data: **1 admin, 1 nurse, 10 doctors, 5 room types, 10 rooms/runtimes, 10 ACTIVE room scanners, 5 services, 1 standard patient type; zero patients/Visits/assignments/tokens/queues/simulation runs**. Scoped seed ESLint passed. Doctor duties are confirmed and open-ended for the local demonstration. Existing migrated ADMIN/DOCTOR RBAC is reused; admin gets explicit lifecycle configuration read/manage. Only the demo nurse receives a dedicated role with lifecycle read/resume/cancel permissions; the global NURSE role is not broadened. Policies remain OFF.

| Room pair | Service type | Doctor logins | Scanner codes |
|---|---|---|---|
| TN01 / TN02 | Vitals, 480 sec | `doctor.tn01@hospital.local` / `doctor.tn02@hospital.local` | `QR-TN01` / `QR-TN02` |
| P101 / P102 | Internal, 900 sec | `doctor.p101@hospital.local` / `doctor.p102@hospital.local` | `QR-P101` / `QR-P102` |
| CLS301 / CLS302 | Laboratory, 1500 sec | `doctor.cls301@hospital.local` / `doctor.cls302@hospital.local` | `QR-CLS301` / `QR-CLS302` |
| CLS304 / CLS305 | Imaging, 1200 sec | `doctor.cls304@hospital.local` / `doctor.cls305@hospital.local` | `QR-CLS304` / `QR-CLS305` |
| P401 / P402 | Conclusion, 600 sec | `doctor.p401@hospital.local` / `doctor.p402@hospital.local` | `QR-P401` / `QR-P402` |

Other planned accounts: `admin@hospital.local`, `nurse.demo@hospital.local`. Packages: `DEMO_SEQUENTIAL` (five steps in sequence), `GENERAL_CHECKUP` (five independent steps), `DEMO_PARTIAL` (vitals → three branches → conclusion), `DIABETES_SCREENING` (vitals → lab → Internal), `DEMO_TWO_STEP` (Internal → conclusion). Existing service-duration values and workflow primitives are reused; routing semantics/formula are unchanged.

## Local runtime and smartphone prerequisites

Portable official **Node 24.23.0 LTS** was downloaded under ignored `artifacts/phase3-preparation/runtime/`, checked against official SHA-256 and executed successfully. No system PATH, Node installation, service, firewall, certificate store or system-wide software was changed. Dot-source `Backend/scripts/database/phase3-env.ps1` from the repository root in each app terminal to select this runtime and the loopback BFF URL for that terminal only.

The existing production frontend started under Node 24 on loopback port 3103; `/scanner`, its manifest and `/patient/login` returned 200, then the process was stopped. Both backend and frontend TypeScript checks passed under Node 24. Offline seed preview and checks of five-service/ten-room counts and dependency graphs passed; both PowerShell scripts parsed without errors. Backend startup remains blocked by pending reset/migrations and must not start a scheduler on the current data. No backend/API/database call was made by the HTTP smoke test; no database seed verification is claimed.

After approved reset/migrations/seed, select portable Node in each terminal; backend `npm run start:dev` (3000), frontend `npm start -- --hostname 0.0.0.0` (3001). Rebuild frontend with `node node_modules/next/dist/bin/next build --webpack` if public Firebase/URL environment changes. Set `CORS_ORIGINS` to the actual trusted frontend origin and keep `BACKEND_INTERNAL_URL=http://127.0.0.1:3000`. The three workspaces use same-origin BFFs and five-second patient/doctor polling; no direct phone database access or simulation WebSocket setup is required.

Backend Firebase project, frontend project/auth domain and the existing service-account file agree on `hospitalmanagement-c12f4`; credentials were checked for presence, not printed. The schema does not store Firebase UIDs: backend maps verified Firebase phone variants to local patients. Reset removes the 124 local profiles and their mappings/sessions, while Firebase accounts remain. A previously used number will need local registration again after Firebase verification. External Firebase users, fictional-number configuration and authorized-domain settings were not queried or changed. Frontend's existing testing flag is true for development; production intentionally ignores that bypass.

Owner smartphone steps remain: configure/verify fictional Firebase test numbers and the chosen authorized HTTPS hostname; provide trusted HTTPS, then install `/scanner` and `/patient/login` on the respective phones and open `/doctor` on the laptop. No trusted HTTPS server/tool was found on PATH during the scoped tool check. A Tailscale or local-CA/reverse-proxy installation/trust/firewall change requires owner approval before executing it. Plain LAN HTTP is insufficient for camera access. Follow the existing Phase 2 setup/manual checklist for the remaining phone work. Keep MySQL private; do not expose its current all-interface listener through the firewall or internet. No physical camera or three-device test has passed yet.

## Required owner decision

Confirm the unclassified profile above is disposable test data (or specify retention). Then explicitly authorize **reset/recreate of only `hospital_management` on localhost:3306, UUID `c52c5602-ee86-11ef-9cba-60e32bf0b143`**, including archived simulation UI history, followed by official migrations/client generation and the reviewed clean seed. Lifecycle activation remains OFF unless separately authorized. Reverify identity/counts and refresh the backup if anything changes before the destructive step. No commit/push has been performed.
