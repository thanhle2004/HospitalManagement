# Security remediation before Git checkpoint

Date: 7 December 2026. Scope: local development environment and reviewed repository checkpoint. No deployment or physical smartphone test is claimed.

## Credential invalidation

Five independent JWT keys were generated from 32 cryptographically random bytes each (256 bits), verified unique and different from the previous values, and written only to Git-ignored `Backend/.env`:

| Setting | Application consumer |
|---|---|
| `JWT_ACCESS_SECRET` | Staff JWT strategy and access-token issuance |
| `JWT_REFRESH_SECRET` | Staff refresh-token issuance/verification |
| `JWT_PATIENT_ACCESS_SECRET` | Patient JWT strategy and access-token issuance |
| `JWT_PATIENT_REFRESH_SECRET` | Patient refresh-token issuance/verification |
| `JWT_DEVICE_ACCESS_SECRET` | Device JWT strategy and access-token issuance |

The corresponding `Backend/.env.example` entries are deliberately empty, with generation instructions. Validation rejects startup with every empty signing setting. Authentication architecture, lifetimes, authorization and routing were not changed.

Reverified local database `hospital_management` at `localhost:3306`, server `ChillingCat`, MySQL 8.0.41, UUID `c52c5602-ee86-11ef-9cba-60e32bf0b143`. Rotated passwords for all 12 demo staff and secrets for all 10 room devices using the existing bcrypt mechanism. Incremented affected token versions and revoked staff refresh sessions. Verified new hashes and rejection of old passwords/secrets. Account IDs, roles, permissions, rooms, device bindings and doctor duties were preserved. No reset, migration or reseed occurred.

The private credential file was replaced securely at `artifacts/phase3-preparation/private-demo-accounts.json`; credentials are not reproduced here. Local backend/frontend processes were restarted under portable Node 24.23.0. No external environment or Firebase resource was changed.

## Verification

- All 12 staff accounts authenticated, refreshed and logged out against the live backend, covering ADMIN, DOCTOR and NURSE.
- All 10 scanner credentials authenticated and returned their assigned rooms.
- Restarted backend rejected old-key staff access, staff refresh and device access tokens; new issued tokens worked.
- Both patient signing keys rejected old signatures and verified new signatures through the configured JWT consumers. This is cryptographic verification only: the database remains patient-empty, and no patient/Firebase account was created.
- Both project typechecks passed under Node 24. Full database identity/role/duty/empty-state checks and final scoped lint are recorded in the local audit evidence.
- Patients, Visits, assignments, QR tokens, physical queues and simulation runs remain empty. Both lifecycle flags remain OFF; check-in deadline remains 600 seconds. Authentication smoke tests generated only normal session/audit/heartbeat metadata.

## Repository audit and preservation

Reachable Git history was inspected across all local refs (35 commits, 941 file blobs at the starting checkpoint). Historical public JWT example values remain in Git history; they are invalidated locally, **not removed historically**. No history rewrite or force-push was performed. No other active local signing/Firebase private-key match was found in that history. Only this local backend environment was identified as using the compromised values; external environments were not inspected. Any external deployment using the historical values must rotate them independently.

Current active signing keys, generated demo credentials and the Firebase private-key fragment were checked against Git-visible files: no matches. The public pre-reset report was sanitized to omit identifying name/UUID/phone details; its original is retained privately outside Git. Database exports, private inventories, credentials, TLS material, browser profiles/storage/traces, dependencies, logs and caches are excluded. Existing ignored model/runtime artifacts remain untouched locally.

All 35,846 compressed research archives were decompressed read-only and checked for sensitive/authentication fields, token/private-key patterns and active signing values; no findings or archive/JSON errors occurred. Archive hashes were recorded without changing files. Historical benchmark results, source, figures and evidence are preserved; no benchmark, simulation or training was rerun. Two pre-existing historical benchmark changes affect generated timestamps only and are preserved as found.

Local redacted evidence: `artifacts/security-checkpoint/rotation-result.json`, `auth-smoke.json`, `archive-audit.json`, and Git audit manifests. These audit files and all secret-bearing operational files remain outside the commit.
