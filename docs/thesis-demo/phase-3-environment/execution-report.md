# Phase 3 — authorized reset and local startup

Date: 6 December 2026. **Local environment ready; lifecycle activation deliberately OFF.**

## Reset, backup and migrations

- Immediately before reset, reverified `hospital_management`, `localhost:3306`, `ChillingCat`, MySQL 8.0.41, UUID `c52c5602-ee86-11ef-9cba-60e32bf0b143`. All 34 original table counts still matched the approved backup.
- Preserved `artifacts/phase3-preparation/pre-reset-20261206-103341.sql`: **4,260,622 bytes**, SHA-256 `5E5D48370BD7821483762FC2FCBF353286AC77FDD1D0B27AAD29B59FE87C8F61`. Rechecked after reset; unchanged. Backup and private account file have owner/SYSTEM access and remain Git-ignored. Restoration instructions remain in [the pre-reset report](pre-reset-report.md).
- Reset only the authorized schema once. Applied **all 12 official migrations**, skipped the legacy seed, and generated Prisma Client 5.22.0. Migration status is current; all checksums match official files; Prisma schema comparison reports **no differences**.
- A Prisma update banner interrupted the legacy PowerShell wrapper after successful client generation. Continued verification without repeating the reset. Normalized MySQL's bigint port representation in seed identity comparison; no application/routing behavior changed.

## Seed and clean operational state

Applied `Backend/prisma/seed-demo.ts`. Verified generated credentials against stored password/secret hashes, effective roles/permissions, active room scanners, idle runtimes, confirmed open-ended doctor duties and exact workflow dependency edges.

| Master data | Verified count |
|---|---:|
| Administrator / nurse / doctors | 1 / 1 / 10 |
| Room types / active rooms / idle runtimes | 5 / 10 / 10 |
| Active scanners / confirmed duties | 10 / 10 |
| Services / steps / dependency edges | 5 / 20 / 13 |
| Roles / permissions / role-permission links | 8 / 25 / 30 |
| Standard patient type | 1 |

Services: `DEMO_SEQUENTIAL`, `GENERAL_CHECKUP` (Independent), `DEMO_PARTIAL`, `DIABETES_SCREENING`, `DEMO_TWO_STEP`. Exact room/account mapping is in [the reference sheet](pre-reset-report.md#prepared-clean-seed-and-accountroom-reference) and machine-readable `artifacts/phase3-preparation/seed-verification.json`.

**Zero** patients, Visits, visit steps/dependencies, assignments, QR tokens, physical queues, routing queues, check-in logs, patient sessions/OTPs, simulation runs/events/violations/decisions/leases. Verified again after startup and smoke testing. Smoke logins produced only normal authentication/audit/heartbeat metadata (three revoked staff refresh records and six audit rows); no clinical history was created.

Lifecycle row: `policy_enabled=0`, `expiration_scheduler_enabled=0`, deadline **600 seconds**, version 0. QR TTL remains **1800 seconds**. Unprepared active assignments: **0**. Neither activation flag was changed.

## Running apps and verification

Both apps remain running with portable **Node 24.23.0**:

- Doctor: [http://localhost:3001/doctor](http://localhost:3001/doctor)
- Scanner: [http://localhost:3001/scanner](http://localhost:3001/scanner)
- Patient: [http://localhost:3001/patient/login](http://localhost:3001/patient/login)
- Admin: [http://localhost:3001/login](http://localhost:3001/login)
- Backend: [http://localhost:3000](http://localhost:3000)

Private generated account/password/device-secret file: **`artifacts/phase3-preparation/private-demo-accounts.json`**. Do not commit or share it. Admin is `admin@hospital.local`; nurse is `nurse.demo@hospital.local`; doctors follow `doctor.<room-number-lowercase>@hospital.local`; scanners use `QR-<room-number>`.

Backend PID **4124**, frontend PID **4704**; recorded in `artifacts/phase3-preparation/application-processes.json`. Frontend binds to loopback; BFF uses `http://127.0.0.1:3000`. Startup logs are in the same ignored directory. For later restarts, select the portable runtime with `phase3-env.ps1`; `phase3-start.ps1` refuses occupied ports. Inspect recorded PID/command lines before stopping processes.

Passed: Node 24 backend build/typecheck, scoped seed/verification/smoke-script lint, PowerShell syntax checks, full database seed verification, and live local Edge smoke via the real BFF/backend. All ten scanner credentials authenticated to their assigned rooms; admin/doctor/nurse sessions worked; admin service/config reads succeeded; doctor TN01 duty was confirmed with an empty queue; patient login and separate manifests loaded. Mobile scanner login, synthetic camera startup, pause/resource cleanup and logout passed. No Firebase calls, patient registration or QR check-in were made. Evidence: `artifacts/phase3-preparation/local-smoke.json`.

## Next owner steps

1. Choose trusted HTTPS (private Tailscale Serve or a trusted local-CA reverse proxy). Additional system-wide installation/trust/firewall changes require approval; none were performed. Keep MySQL unexposed. Frontend is currently laptop-local until an approved HTTPS proxy is prepared.
2. Configure/verify the chosen Firebase authorized HTTPS hostname and fictional test-phone numbers in project `hospitalmanagement-c12f4`. External Firebase accounts/resources were not changed. Deleted local phone profiles must register again after Firebase verification.
3. Install `/scanner` and `/patient/login` on the two phones. Use the existing [three-device setup/manual checklist](../phase-2-interfaces/setup-and-checklist.md) with this authorized reset database and new private credentials.
4. Request separate approval to activate both lifecycle flags on this exact verified database before deadline/suspension/resume testing. Then create fresh patient Visits for the actual demonstration.

Physical smartphone camera scanning, Firebase phone authentication and the three-device demonstration remain untested. No other database, firewall, system-wide software, existing thesis documentation, historical benchmark/model/research artifact, routing algorithm or Firebase account was modified. No Phase 1C.3 work, commit or push was performed.
