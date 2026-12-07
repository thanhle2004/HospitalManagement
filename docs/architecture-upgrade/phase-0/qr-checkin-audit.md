# Existing scanner check-in and future room display readiness

All current-code findings are **VERIFIED (source inspection)** unless marked otherwise. Future requirements are recommendations, not implemented contracts. Paths in this report use `Backend/src/modules/` unless fully specified.

## Current trust and execution path

1. Staff with `devices.manage` creates a QR_SCANNER attached to Room. `devices.service.ts` creates a random secret, bcrypt cost 10 hash, and returns plaintext once. Code is unique.
2. `POST /device-auth/login` checks code/secret and ACTIVE, updates heartbeat, signs device-only JWT (default 12h). Device JWT strategy re-reads active status and tokenVersion for requests. Disabling or regenerating secret increments tokenVersion (`devices.repository.ts`), invalidating old tokens on subsequent HTTP validation. Room reassignment updates room relation; it does not increment tokenVersion.
3. Routing creates a random VisitToken linked uniquely to an assignment. Default expiry 30 minutes; `routing/utils/generate-qr-token.util.ts` supplies token generation. This is a **patient assignment QR presented to the scanner**, not a shared rotating room QR.
4. `POST /check-in` is public to the global staff guard but explicitly guarded by DeviceJwtAuthGuard. It looks up device, token, assignment and step; checks unused, expiry, same room, WAITING and ASSIGNED.
5. Transaction locks Room FOR UPDATE; unconditionally marks token used; updates assignment/step CHECKED_IN; appends max position + 1; creates success CheckInLog.
6. After commit, heartbeat is awaited, then visit-updated and room-queue-updated are emitted. Response includes step/status/room/position. Expired/used/wrong-room/status failure logs are outside transaction. Missing/unknown tokens have no log because assignment FK is mandatory.

## Previously identified risks: current status

| Risk | Exists? / evidence / effect |
|---|---|
| Token/status checks before transaction | **Yes**, `check-in.service.ts:56–126`. Row lock occurs only after all checks; no locked re-read of Visit terminal status. INFERRED stale-state races with cancellation/reassignment. |
| Duplicate check-in | **Partially protected**, queue assignment uniqueness and sequential 409; not idempotent successful replay. Concurrent duplicate may cause Prisma uniqueness failure/rollback rather than a domain-level replay response. Actual DB race UNKNOWN. |
| Conditional token consumption | **Missing**, `visit-tokens.repository.ts:26` uses update by id only, no usedAt/expiry predicate or count guard. |
| Failure after commit | **Yes**, heartbeat failure rejects before event publication. **VERIFIED executed mock test** `check-in.phase0.spec.ts` demonstrates this ordering without a DB. Event handler failures/delivery also not transactional. |
| Production no-show processing | **Missing caller**, source search finds `cancelNoShow` invoked by simulation actor only; no production scheduler. Expired assignment can retain workload and block further routing. |
| Scanner ACTIVE requirement | **Still present**, `rooms.repository.ts:91`; no heartbeat freshness criterion. Room-based PWA check-in cannot simply be added while assuming scanner-free eligibility. |
| Admin reorder vs check-in | **Uncoordinated**, reorder does not acquire check-in's room lock or wrap reads/update/audit. Unique constraint can reject collisions; it does not deliver safe retry semantics. |
| Used QR in patient DTO | **Still present**, `visits.mapper.ts:54–75` returns current assignment.qrToken.token/expiry without usedAt filtering. Frontend status-based rendering may hide it, but payload still contains it. |

**INFERRED**: preserve unique queue entry/assignment, consistent status transitions, workload neutrality at check-in, current room validation and audit provenance when introducing another channel. Do not infer that an HTTP failure means patient is not checked in; use an authoritative status read for recovery.

## Room display audit: actual absence matters

**VERIFIED (repository-wide route/device search)**: DeviceType contains only QR_SCANNER. No dedicated room-display frontend route, display JWT, display queue API or display-specific credential lifecycle was found. An external/Android display application may exist elsewhere: **UNKNOWN**. It cannot be described as implemented in this repository.

Existing alternatives are `/admin/queue` and Doctor workspace queue: Admin polls every 5s, Doctor queue every 5s and duty assignments every 15s; patient detail polls 5s, list 10s. `RealtimeGateway` emits room/visit invalidations to authorized-at-connect rooms, but it excludes device JWT and current general staff/patient hooks use polling. This is not an authenticated room-display subscription.

| Requested display property | Evidence / gap |
|---|---|
| Association/authentication | Scanner has device.roomId and device JWT; no display-specific principal. |
| Queue retrieval/updates | Staff endpoints return identifiable fullName/phone, not a privacy-minimized public display contract. Polling exists for staff; no display SSE/socket/poll client. |
| Disconnected behavior | No display stale indicator/expiry policy found. Staff React Query data can remain stale on connection loss; no room-display behavior can be asserted. |
| Disable/reassign | Scanner management supports disable, room reassign and secret regeneration; these cannot be assumed to manage displays. |
| QR layout capacity | INFERRED: staff room cards could inspire a queue+QR layout, but no actual kiosk layout was available to verify fit, legibility or privacy. |

## Requirements before future dynamic room QR

**UNVERIFIED design recommendations**, requiring a separate implementation phase:

- Separate public room challenge from patient assignment token and display device secret. QR contains no patient identifiers, clinical data or reusable privileged credentials.
- Bind challenge to room, expiry, issuer/audience and credential version; configure rotation, maximum age, clock-skew allowance and online revocation. Admin enable/disable/revoke/regenerate actions require explicit permission and audit.
- Authenticated patient owns active assignment; backend atomically validates visit/step/assignment/room/challenge, consumes or records the appropriate replay key, changes status and creates exactly one queue entry. Both channels must use the same command and locking order. A room challenge shared by many patients must not be globally consumed by the first patient.
- Define retry/idempotency response and distinguish expired, wrong-room, cancelled, already checked in, and unknown challenge. Return authoritative state after committed-but-lost responses.
- Issue least-privilege display credentials; deliver only privacy-approved queue labels. Existing staff DTOs are inappropriate for a hallway display without minimization.
- Disable stale QR when offline or credential validity is uncertain; show last refresh and room identity. Define overlap/grace during rotation without accepting revoked credentials.
- A scanned displayed QR proves possession of the QR content, not physical presence. Photos/shared links remain possible; do not claim location verification from QR alone.
- Preserve scanner fallback, staff-assisted identity verification with a separately authorized/audited endpoint, and clear patient reconnect guidance. Do not allow offline queue mutation or issue shared scanner JWT to patients.

No room QR, display authentication, nurse assistance endpoint, rotation scheduler or database change was implemented.
