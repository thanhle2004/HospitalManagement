# Proposed minimal schema design

**TECHNICAL DESIGN PROPOSED; OWNER APPROVAL REQUIRED.** Illustrative only: actual schema/migrations are untouched. No schema validation against a migrated database has run.

## Alternatives

| Approach | Clarity / invalid combinations | Complexity / migration / compatibility | Audit, routing, workload and simulator |
|---|---|---|---|
| A: explicit SUSPENDED + EXPIRED | Unambiguous Visit hold versus terminal assignment; still needs cross-row transaction rules | Two enum additions plus small metadata; closed frontend unions/readers must adapt before activation | Easy routing gate and active-status exclusion; history direct; synthetic old path unchanged when new policy excluded |
| B: WAITING + suspension flag; assignment CANCELLED + NO_SHOW_TIMEOUT | Existing assignment reason is usable, but Visit WAITING becomes both active and suspended; every consumer must remember flag | Fewer enum changes, more combinations/conditional queries; old readers silently route/display held Visit | Old and new no-show assignment labels overlap; reason and Visit required to distinguish; higher maintenance risk |
| C: related suspension/expiration record | Clear event history if well constrained, but current effective state requires joins | New table/uniqueness/current-event rules, larger query surface and rollout | Audit strong, but every routing/read path needs extra lookup; accidental omission more likely |

Recommend A with existing ActivityLog for history, not a second lifecycle-event table. This is the smallest design judged reliable, not the fewest columns at any semantic cost. Dedicated suspended step, Visit firstExamStartedAt, resumeAt, cancelReason duplication, token-revokedAt and routing outbox are unnecessary initially. Existing assignment start evidence and existing cancelledAt fields remain authoritative. Expired assignment cancelReason stays null; old synthetic CANCELLED/NO_SHOW_TIMEOUT stays distinguishable.

## Illustrative Prisma diff

```diff
 enum VisitStatus {
   CREATED
   WAITING
   IN_PROGRESS
   COMPLETED
   CANCELLED
+  SUSPENDED
 }
 enum AssignmentStatus {
   WAITING
   CHECKED_IN
   IN_PROGRESS
   COMPLETED
   CANCELLED
+  EXPIRED
 }
 model Visit {
+  suspendedAt      DateTime? @map("suspended_at") @db.DateTime(3)
+  lifecycleVersion Int       @default(0) @map("lifecycle_version")
 }
 model VisitAssignment {
+  checkInDeadlineAt DateTime? @map("check_in_deadline_at") @db.DateTime(3)
+  expiredAt         DateTime? @map("expired_at") @db.DateTime(3)
+  @@index([status, checkInDeadlineAt, id])
 }
 model RoutingQueue {
+  version       Int       @default(0)
+  lastAttemptAt DateTime? @map("last_attempt_at") @db.DateTime(3)
+  nextAttemptAt DateTime? @map("next_attempt_at") @db.DateTime(3)
+  @@index([status, nextAttemptAt, visitStepId])
 }
+model LifecyclePolicyConfig {
+  id                         Int      @id
+  checkInDeadlineSeconds     Int      @default(600) @map("check_in_deadline_seconds")
+  policyEnabled              Boolean  @default(false) @map("policy_enabled")
+  expirationSchedulerEnabled Boolean  @default(false) @map("expiration_scheduler_enabled")
+  version                    Int      @default(0)
+  updatedAt                  DateTime @updatedAt @map("updated_at") @db.DateTime(3)
+  @@map("lifecycle_policy_config")
+}
```

The config row has fixed id=1, seeded during approved migration/activation preparation. Append enum members rather than reorder existing members; actual MySQL DDL/rebuild behavior still requires rehearsal. Flags are deployment controls, not ordinary duration-configuration DTO fields. No per-room/service configuration. ORM cannot infer singleton id=1 or legal state combinations from these declarations: service validation and deployment checks must enforce them. Proposed SQL CHECKs are deferred pending actual MySQL deployment/version rehearsal; do not claim they already exist.

| Change | Type/default/nullability, relations/index | Backfill and reason | Compatibility/risk |
|---|---|---|---|
| VisitStatus.SUSPENDED | Enum addition; no default change | No historical conversion; only new policy writes | Every Visit status gate/DTO/consumer must handle it; old binary rollback unsafe after writes |
| AssignmentStatus.EXPIRED | Enum addition; no default change | No historical CANCELLED rewrite | Active workload list already excludes it, but `not CANCELLED` projections need correction |
| Visit.suspendedAt | Nullable DATETIME(3), no default/index/FK | Null existing; set only while currently suspended, clear on resume/cancel; event history in audit | Require status=SUSPENDED iff nonnull for new-policy records; validate old anomalies |
| Visit.lifecycleVersion | Nonnull Int default 0, no extra index (Visit PK reads) | 0 existing; increment successful suspension/resume/cancel only | Identifies transition generation and fences delayed commands; not general optimistic version of all Visit fields; overflow must fail safely |
| Assignment.checkInDeadlineAt | Nullable DATETIME(3), no default | Null for excluded synthetic/legacy until approved rollout; persist assignedAt+duration for new production policy | Active policy + production WAITING requires nonnull; missing data is controlled policy-not-ready error, never infinite authorization |
| Assignment.expiredAt | Nullable DATETIME(3), no default | Null existing; clock of actual expiration commit decision | Records processing delay relative deadline without relabeling cancelledAt; require EXPIRED iff nonnull for new rows |
| Assignment composite index | status, deadline, id | Build online behavior must be rehearsed; no backfill | Supports ordered bounded expiry scan; row sizes/lock times unknown until rehearsal |
| RoutingQueue.version | Nonnull Int default 0, no new FK | 0 existing; increment on attempt-result/reset | Fences stale failure write after rollback; recreation also checked against Visit lifecycleVersion and enqueueAt |
| RoutingQueue.lastAttemptAt | Nullable DATETIME(3) | Null means never attempted/unknown legacy; set successful failure bookkeeping | Operational age, not lease; PROCESSING unused by new attempts |
| RoutingQueue.nextAttemptAt/index | Nullable DATETIME(3), composite above | Null eligible immediately; populated for retry backoff | Existing queue remains source of truth; new worker gates due-time, limit and Visit state |
| LifecyclePolicyConfig | Fixed Int PK, nonnull integer/booleans/version/time; no FKs | Seed 600, flags false, version 0; updates audited with existing ActivityLog | New singleton model necessary because existing env config is not admin-editable/shared; missing/invalid row fails activation/readiness, never silently resets live assignments |

No schema changes to VisitToken, RoomRuntime, RoomQueueEntry, CheckInLog, ActivityLog, research tables or RBAC joins. Add permission/action catalog data later through reviewed additive migration/seeding, not broad reseeding. Actor IDs/reasons and before/after states are scalar metadata accepted by the existing audit validator; new action-specific validators should enforce required keys.

Database FKs/unique keys continue enforcing existence, one token/queue per assignment and room-position uniqueness. Parent locks enforce one active assignment and cross-row legal states. None of the proposed new fields creates a database conditional uniqueness guarantee. No hard deletion of real clinical history is authorized.
