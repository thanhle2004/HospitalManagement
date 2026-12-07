# Migration and rollout proposal

**PROPOSED — OWNER APPROVAL REQUIRED. NOT TESTED.** No real patient data, database connection, migration file or schema mutation was used. Follow the repository's `Backend/prisma/baseline/README.md`: historical init migrations must not be blindly replayed against an existing legacy database. Actual schema-only baseline/drift and backup-restore rehearsal need a separately authorized target/clone.

## Legacy choices

| Option | Effect | Assessment |
|---|---|---|
| A: assignedAt +600s for all old WAITING | Faithful original age; can immediately expire most old allocations | Reject as default rollout: unannounced mass suspension risk |
| B: explicit transition grace | Existing production WAITING receives activation UTC + approved grace (recommend 600s), recorded as migration exception | Recommended with staff/patient notice, maintenance window and token handling below; bounded backlog without retroactive penalty |
| C: only new allocations | Old WAITING stays null/unmanaged until manual resolution | Lowest immediate surprise but leaves indefinite phantom workload and two policies; alternative requires explicit exception registry and operational drain |

Recommend B (O09), not approved yet. This one-time transition exception is not a general deadline-extension endpoint. New assignments always calculate from their own assignedAt. Grace duration and activation instant must be documented/audited, not reset by a rerun. Freeze assignment creation/check-in during the short cutover, not ongoing exams; drain in-flight mutators. If the cutover overruns the announced window, stop and obtain a new coordinated activation plan before exposing stale grace deadlines.

## Conceptual data handling

| Record category | Proposed action |
|---|---|
| Production WAITING, unused token valid beyond new grace deadline | Set deadline once to activation+grace; keep original assignedAt and token expiry |
| Production WAITING, expired/missing token or validity shorter than grace | Do not silently extend security expiry. Require reviewed one-time token replacement and patient refresh/communication during cutover, or staff-assisted deferral/manual resolution before activation. New opaque token replaces unused allocation authorization, audit rotation without raw token. This migration exception requires O08/O09 approval; ordinary regeneration remains out of scope |
| WAITING with used token, queue, missing dependency/room or conflicting active assignment | Integrity exception; stop activation for affected cohort, no automatic repair or expiration |
| CHECKED_IN / IN_PROGRESS | Preserve queue/runtime/token replay and clinical history; nullable historical deadline allowed; never expire by this worker |
| COMPLETED / CANCELLED assignments | Preserve statuses, reasons and timestamps; no inferred expiredAt or retroactive EXPIRED conversion |
| Active Visit without active assignment | Reconcile valid READY work under Visit lock; preserve dependencies; missing history/irreconcilable graph enters manual review |
| Pending/failed RoutingQueue | Keep rows, initialize version=0, timestamps null when unknown; no duplicate enqueue |
| Exhausted entries | Do not silently reset retry counts; report counts, recover by authorized explicit operation after rollout |
| Legacy PROCESSING rows | Under Visit lock, exclude suspended/terminal, validate READY/no active; reset eligible work once with audit; no lease assumptions |
| Synthetic Visit or Patient marker | Leave new deadline null and legacy no-show policy unchanged; exclude production migration/worker. Mismatched markers quarantined, never reclassified as real |

## Ordered deployment

1. **Preflight:** owner signs technical choices; verify actual schema/migration history and InnoDB constraints using approved schema-only evidence; backup/restore rehearsal on disposable clone; identify counts of anomalies without exporting patient content. Confirm historical retention permits proving never-started care; ambiguous legacy Visits are excluded from patient cancellation until resolved.
2. **Additive migration rehearsal:** add enum values/nullable fields/config row/routing metadata/indexes; measure locks/table rebuild on representative synthetic data; preserve all old rows. Validate Prisma generation and old-reader compatibility in a disposable database. No blanket `migrate reset` on unknown targets.
3. **Compatibility release, flags false:** all backend instances understand new enums, routing/doctor/check-in/workflow gates, DTO projections, clocks and protected config. Prepare existing frontend consumers for SUSPENDED/EXPIRED/deadline displays without building future PWAs. This required compatibility slice needs owner authorization in 1C.2; if frontend changes remain forbidden, activation stays blocked.
4. **Queue safety foundation:** before resume/suspension activation, durable READY upsert/reconciliation and suspended/terminal exclusion must be in all ready/cron/manual/direct paths. 1C.3 enhancements cannot be prerequisites deferred until after an unsafe 1C.2 activation.
5. **Backfill preparation/cutover:** stop new allocations and scans briefly, drain mutators, identify production WAITING with both synthetic markers null, apply B once in bounded idempotent batches by primary key; record exact activation/grace and counts. Review token exceptions. No live patient data accessed in this design phase.
6. **Activate policy:** enable policyEnabled through approved operational runbook, all instances consistent, confirm newly created production WAITING has deadline and QR TTL compatible. Existing assigned deadlines always enforced even if scheduler flag is off. Resume/cancel and status reads enabled only after their gates.
7. **Observe discovery-only expiration scan:** count overdue synthetic-excluded candidates and exceptional states; no mutation until approved activation. Enable expirationSchedulerEnabled; monitor delays, contention, workload release, routing exhaustion and audit consistency. Run multi-instance rehearsal before production enablement, not afterward.
8. **Post-check:** no active assignment on SUSPENDED/terminal Visits; no orphan queues; no wrong runtime; completed rows unchanged; every expiry has one audit; new assignment fresh token/deadline; recovery handles no-room and exhausted states. Compare protected artifact hashes.

## Disable and rollback

- Disable worker flag first to stop new scheduled expirations; in-flight expiration may finish based on its validated flag read. For immediate quiescence drain workers before changing state.
- Disabling worker does **not** reopen deadlines, unsuspend Visits, re-enable QR or stop authoritative initial-scan enforcement. Keep recovery excluding SUSPENDED/terminal and keep resume/cancel available.
- If new assignment policy must stop, quiesce new production routing while policyEnabled=false; do not create null-deadline allocations under an activated policy. Existing historical exempt rows remain explicitly classified by rollout.
- Roll back to a compatible binary that understands new states; after first SUSPENDED/EXPIRED write, reverting to a pre-1C binary is unsafe. No automatic enum/column drop or destructive down migration. Keep audit/history and issued deadlines. Restore backup only under a separate approved incident plan reconciling post-backup clinical activity.
- Schema rollback, automatic token extension, history rewrite and deleting lifecycle audit are not acceptable feature-disable shortcuts.
