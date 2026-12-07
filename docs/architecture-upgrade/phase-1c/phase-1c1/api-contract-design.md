# Proposed API contracts and compatibility

**PROPOSED, not implemented or approved.** Routes follow existing `/visits/me/:id`, staff `/visits/:id`, `/routing/process-now`, and `/device-auth` conventions. New explicit status codes use HttpCode rather than relying on Swagger annotations. All responses retain the existing envelope `success,statusCode,requestId,timestamp,data`; new errors add an allowlisted `code` to the current error envelope. Existing AllExceptionsFilter strips such fields today, so the additive filter change and contract tests are required. Existing unrelated error shapes/messages need not be rewritten.

## Shared contracts

UUID Visit IDs; positive integer assignment IDs; strict bodies reject unknown fields. `expectedLifecycleVersion`/`expectedVersion` nonnegative integers. No actor ID, patient ID, assignment room, deadline time or authorization flags accepted from the caller. New endpoints return Cache-Control: no-store; BFF forwards that outward and keeps same-origin mutation/CSRF protection. Limits and error responses must not expose raw QR or another patient's existence.

`LifecycleView` proposed payload:

```json
{
  "visitId": "uuid", "status": "SUSPENDED", "lifecycleVersion": 1,
  "serverTime": "2026-11-30T03:00:00.000Z",
  "suspendedAt": "2026-11-30T02:59:59.000Z", "suspensionReason": "DEADLINE_MISSED",
  "canResume": true, "canCancel": true, "ineligibilityCode": null,
  "routing": {"state": "BLOCKED_SUSPENDED"}, "currentAssignment": null,
  "latestExpiredAssignment": {"id": 42, "status": "EXPIRED", "expiredAt": "2026-11-30T02:59:59.000Z"}
}
```

When active, `currentAssignment={id,visitStepId,status,assignedAt,checkInDeadlineAt,deadlineElapsed,room:{id,roomNumber,name},qrAvailable,qrExpiresAt}`. No raw QR in this new status-only read; existing owner detail remains QR delivery until an approved minimal projection change suppresses unavailable/used/expired QR. Historical assignment representation is separate from current active allocation and sorted by assignedAt then id. Routing states: ASSIGNED, PENDING, RETRY_SCHEDULED, EXHAUSTED, BLOCKED_SUSPENDED, TERMINAL, NO_READY_STEP, INTEGRITY_REVIEW. Status reflects durable rows, not optimistic event dispatch. Eligibility is actor-specific advisory; commands revalidate it. Never promise a next room until assignment commits.

Mutation payload: `{applied:boolean, lifecycle:LifecycleView}`; current state may already include separately committed routing when read, or show PENDING. No guarantee of assignment in the resume response. Config view: `{checkInDeadlineSeconds,version,updatedAt}`. Error data contains no raw clinical graph.

| Method / proposed route | Auth, permission, resource | Body → success | Transaction / audit / idempotency |
|---|---|---|---|
| POST `/visits/me/:id/resume` | Patient JWT, owner | `{expectedLifecycleVersion}` → 200 mutation payload | Visit tx; VISIT_RESUMED; matching generation repeats current state |
| POST `/visits/:id/resume` | Staff JWT, effective NURSE + `visits.resume.hospital`, production hospital scope | `{expectedLifecycleVersion,reason:"PATIENT_REQUEST"}` → 200 | Same domain command, different authenticated actor; no broad queue permission |
| POST `/visits/me/:id/cancel` | Patient JWT, owner and never-started history | `{expectedLifecycleVersion,reasonCode:"PATIENT_LEFT"}` → 200 | Visit/all affected Rooms transaction; patient cancellation audit; matching terminal replay no-op |
| POST `/visits/:id/cancel` | Staff JWT + `visits.cancel.hospital`, no current exam | `{expectedLifecycleVersion,reasonCode,reason}` → 200 | Same locks/history preservation; staff audit with mandatory reason; no clinical override |
| GET `/admin/lifecycle-policy` | Staff JWT, ADMIN effective role + `lifecycle.config.read` | No body → 200 config view | Read only; no mutation audit |
| PATCH `/admin/lifecycle-policy` | Staff JWT, ADMIN + `lifecycle.config.manage` | `{checkInDeadlineSeconds,expectedVersion,reason}` → 200 config view | Config row version CAS + audit in one tx; duplicate desired value returns current success only if version/result match, conflicting update 409 |
| POST `/routing/visits/:id/retry` | Staff JWT + `routing.recover.hospital`, reason | `{expectedQueueVersions:[{visitStepId,version}],reason}` (1–100 unique entries, all current exhausted work) → 202 `{accepted:true,routingState}` using current derived state | Visit lock; only current eligible exhausted READY rows reset; expected versions fence duplicate/later retries; one recovery audit. Process-now alone does not reset exhaustion |
| GET `/visits/me/:id/lifecycle` | Patient JWT, owner | No body → 200 LifecycleView | Current authoritative read, no business mutation; no raw QR |
| GET `/visits/:id/lifecycle` | Staff JWT + `visits.lifecycle.read.hospital` | No body → 200 actor-scoped LifecycleView | Audited sensitive read where required; no general patient directory grant |

Common errors: 400 INVALID_REQUEST (shape/range), 401 AUTHENTICATION_REQUIRED, 403 PERMISSION_DENIED (staff scope), 404 VISIT_NOT_FOUND (including cross-patient new routes), 409 STALE_LIFECYCLE_VERSION / VISIT_NOT_SUSPENDED / VISIT_TERMINAL / EXAM_ALREADY_STARTED / EXAM_IN_PROGRESS / CLINICAL_HISTORY_UNVERIFIED / LIFECYCLE_INTEGRITY_CONFLICT / CONFIG_VERSION_CONFLICT / ROUTING_NOT_RECOVERABLE, 503 LIFECYCLE_BUSY / POLICY_NOT_READY. Reads omit mutation-only conflicts. Retain existing route ownership errors for old APIs unless separately approved. Proposed code addition is allowlisted and does not expose database errors.

## Existing scanner and doctor contracts

`POST /device-auth/login` remains `{code,secret}` with existing token response and 200. `POST /check-in` remains `{token}` with current four response fields and existing default 201. No patient JWT or staff JWT substitute. Preserve wrong-room/device checks before lifecycle disclosure. Add initial deadline conflict 409 ASSIGNMENT_DEADLINE_EXPIRED; missing policy deadline 503; expired/revoked token and authorized consumed-token replay retain Phase 1A status/security semantics. Old QR after expiration is deleted and returns existing unknown-token 404. Scanner PWA requires online device login, current room binding and camera permission; no offline success, no room QR, no browser implementation here.

Doctor completion recommendation is option C: preserve `{visitAssignmentId,status}` and existing success status; after committed completion return success even if routing delayed, with authoritative progress through Visit lifecycle read. This **changes failure semantics** and requires O17 approval even without new response fields. Option A preserves today's postcommit rejection but misleads retries; B adds routingStatus to completion response but requires broader DTO/client coordination. Duplicate completion remains existing 409 (read to reconcile lost response); no claim of new doctor idempotency. Critical routing failures must record durable pending/exhaustion state and telemetry, never be relabeled optional notification failures.

Closed frontend status maps, API schema consumers and patient assignment projection must be updated/tested before new-state activation in a separately authorized compatibility slice. New PWAs, UI screens, room displays and navigation are not part of this design implementation.
