# Phase 2 — patient flow interfaces

Date: 2026-12-06. Verdict: **CONDITIONAL READY**. Interfaces are implemented and automated checks pass. The owner must complete isolated demo database preparation, trusted HTTPS/Firebase configuration and use Node 24+ before manual three-device testing. No physical-device demonstration is claimed.

## Implemented

- Patient PWA retains login, service registration, room/progress display and five-second visit polling. Added backend-authorized, lifecycle-versioned resume/cancel controls, cancellation confirmation, deadline display and mutation error feedback. QR display now requires matching current lifecycle metadata, unexpired token/deadline, online state and data younger than 15 seconds. Token changes remount QR rendering, avoiding a previous QR remaining during image generation. Suspended/cancelled/completed Visits show no QR. Backend does not expose patient queue position/estimated wait: UI explicitly says these are unavailable.
- Dedicated `/scanner` mobile workspace with room device code/secret login, server-confirmed device/room identity, rear-facing camera preference, ZXing QR decoding, single in-flight check-in, held-code suppression, success/backend error/network feedback, session-expiration logout, pause/retry and switching room devices through logout/login. Camera tracks and pending fetches are released/aborted on cleanup; a late-acquired camera is immediately released after cancellation. Credentials and QR values are never persisted by the workspace.
- Allowlisted same-origin scanner BFF reuses `/device-auth/login` and `/check-in`, forwards only device authorization, enforces same-origin mutations, uses no-store and a 15-second upstream timeout. Added small guarded `GET /device-auth/me` returning only identity/bound room, never a secret/hash. Existing login/token/check-in contracts are unchanged. No room override is exposed.
- Scanner manifest has its own name, identity, entry and scope; its worker caches nothing. Existing Patient manifest and static-only caching are preserved. Scanner reuses hospital icon artwork.
- Existing Doctor Dashboard already displays duty/room, polls checked-in queue every five seconds, starts/completes exams and invalidates queue queries after actions. No redesign was necessary. Existing doctor completion/dependency tests and mock-browser workflow verification cover the reused behavior.

## Verification

- PASS: backend five focused Jest suites, 61 tests (device identity/token revocation, doctor actions/dependency dispatch, check-in deadline/idempotency, patient QR projection). These are mocked service tests, not new database integration runs.
- PASS: backend scoped ESLint, TypeScript and Nest build.
- PASS: frontend five existing unit tests and four patient service-worker cache-policy tests.
- PASS: final frontend typegen/TypeScript, scoped ESLint and supported production `next build --webpack`, including scanner routes. Final test-source TypeScript check also passed.
- PASS: **14/14 Phase 2 browser tests**, headless installed Microsoft Edge, final production build: real QR decode from canvas stream; rear-camera constraints; request locking/repeat suppression; success/error/session/network states; permission denial; late camera acquisition after logout; cleanup; scanner worker scope; patient mobile QR/deadline expiry, lifecycle resume/cancel/completion and dependent package registration; doctor queue/start/complete refresh; manifest/BFF restrictions. [Machine-readable results](../../../artifacts/phase2-interfaces/phase2-browser-results.json).
- PASS: **11/11 existing Patient PWA/staff-access browser regressions**, including offline cache isolation, QR rendering/session/logout, separate metadata, desktop installability check and emulated iOS/standalone/install-prompt behavior. [Machine-readable results](../../../artifacts/phase2-interfaces/pwa-browser-results.json). No native installation was performed.

Browser tests use mocked API responses and real ZXing decoding from a synthetic QR drawn into a canvas MediaStream. They exercise browser rendering/request behavior; they do not verify physical camera focus, phone permissions/installation, real Firebase, or a live three-device backend session. Prior Phase 1C.2 real-MySQL next-assignment evidence is reused; its full concurrency suite was not repeated.

## Setup and limits

Follow [setup and manual Phase 3 checklist](setup-and-checklist.md). Remaining preparation: owner authorization and identity verification for a separate demo database, official migrations/seed/permissions, lifecycle activation only on that target, trusted HTTPS and Firebase test-number configuration. Nothing was created, migrated, reset or activated in any database during Phase 2. No application database was accessed. No commit/push was performed. Existing unrelated dirty work was preserved.

The current ZXing browser dependency is pinned to 0.2.1; its library peer requires Node 24+. The available host runs Node 22.13.1 and npm reports an engine warning, although compilation/tests can run. Use Node 24+ for the demonstration setup and perform `npm ci` there.

Polling can take approximately five seconds to reflect remote invalidation/next routing; stale data is suppressed after 15 seconds and local deadline checks use lifecycle server time plus elapsed client time. The backend remains authoritative at scan submission. Camera preference is best-effort and must be verified on both target phone browsers. Backgrounding pauses the scanner until explicitly reopened. An uncertain network result requires removal/retry of the QR; backend idempotency decides its outcome. No offline scans are queued. Existing Phase 1C.3 routing recovery behavior remains out of scope.

Rerun from `Frontend`: `npm run typecheck`, scoped ESLint on the changed files, `npm run test:unit`, `npm run test:pwa`, and `node node_modules/next/dist/bin/next build --webpack`. Then set `$env:PWA_BROWSER_CHANNEL='msedge'` in PowerShell and run `npm run test:phase2` and `npm run test:pwa:browser`. Tests use separate ports 3102/3101; Phase 2 artifacts go under ignored `artifacts/phase2-interfaces/`. Backend regression scope is the five test files named above under `device-auth`, `doctor`, `check-in` and `visits`; no database connection is needed. Phase 2 stops here; actual devices are owner-tested in Phase 3.
