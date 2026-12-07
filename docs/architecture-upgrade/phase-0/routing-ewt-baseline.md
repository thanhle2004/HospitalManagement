# Production routing and EWT baseline

Evidence convention: **VERIFIED (source inspection)** throughout implementation sections; executed mock tests are labeled separately. Database isolation and actual deployment behavior remain **UNKNOWN**. This baseline covers the dirty working tree on 2026-11-19, not historical documentation.

## Exact production algorithm

`Backend/src/modules/routing/routing-engine.service.ts:100` (`routeNextForVisit`) does the following in one Prisma transaction:

1. Locks the Visit row using `SELECT id FROM visits WHERE id = … FOR UPDATE`.
2. Returns without assignment for missing, COMPLETED or CANCELLED visits, or any active assignment counted through the Visit's steps.
3. Reads all VisitSteps and keeps status **READY**. It trusts that status; it does not independently recompute prerequisites here.
4. For every READY step, loads RoomType and eligible rooms. For simulation-tagged visits, additionally intersects room IDs with the run configuration; malformed/missing simulation config yields an empty allowed set.
5. Eligibility (`Backend/src/modules/rooms/rooms.repository.ts:71`): matching room type, Room ACTIVE, at least one confirmed currently covering doctor shift whose doctor has legacy DOCTOR role and ACTIVE status, and at least one ACTIVE QR_SCANNER. `startTime <= now`, `endTime == null OR endTime > now`. Scanner heartbeat age is **not** checked. No geographic or patient-type filter exists in this query.
6. Creates a candidate per eligible step-room pair. Workload comes from assignments, not `RoomQueueEntry` or a cached runtime count.
7. Always uses `DEFAULT_ROUTING_STRATEGY_NAME = MIN_ESTIMATED_WAITING_TIME`; `registry.get()` has no supplied strategy name. Config's `ROUTING_STRATEGY` parser does not change live selection.
8. Claims the chosen READY step using conditional `updateMany(id, visitId, status=READY)` → ASSIGNED, then checks active assignments again.
9. Creates WAITING assignment and a random VisitToken with expiry, deletes the selected routing queue entry, commits. Other independent READY steps remain ready.
10. Best-effort writes RoutingDecision outside the transaction, then emits `visit.updated`. Logging failure is caught and does not undo routing.

## Formula and units

From `Backend/src/modules/routing/repositories/visit-assignments.repository.ts:60` and engine candidate construction:

```text
inServiceCount = count(assignments in this room with status IN_PROGRESS)
waitingCount   = count(assignments in this room with status WAITING or CHECKED_IN)
averageSeconds = room.avgProcessTime ?? roomType.avgProcessTime
EWTseconds     = (inServiceCount + waitingCount) * averageSeconds
```

This is estimated wait, not estimated completion time: an empty room has EWT 0. It charges a full average duration for an in-progress patient; it does not subtract elapsed service or estimate residual time. It does not add the new patient's own service duration or walking time. Room averages and room-type averages are stored in seconds (migration `20260928080000_avg_process_time_seconds`); simulator event times are milliseconds.

**VERIFIED (source)**: WAITING is assigned but not checked in, hence pre-arrival workload. CHECKED_IN represents successful recorded physical arrival through the scanner channel; it is not continuous location evidence. IN_PROGRESS is assigned service. Completion/cancellation leave all active counts. Check-in changes the same assignment WAITING → CHECKED_IN; both belong to the same waiting-count query. The additional queue entry is not counted by this formula, so check-in does not double-count in the implemented query.

## Deterministic ties

`Backend/src/modules/routing/strategies/min-estimated-waiting-time.strategy.ts:12` sorts ascending by:

1. `estimatedWaitingSeconds`
2. `visitStepDisplayOrder`
3. `room.sortOrder`
4. `visitStepId`
5. `room.id`

Equal EWT for the best two candidates produces reason `DETERMINISTIC_TIE_BREAK`; otherwise `MIN_ESTIMATED_WAITING_TIME`. Room-number lexical order is not a tie-breaker. Candidate arrays are copied before sorting. Other registry strategies are SHORTEST_QUEUE, ROUND_ROBIN, RANDOM and LEAST_UTILISED, used by isolated experiments.

## Dependencies, retries, rerouting and concurrency

`visits.service.ts:322` resolves dependencies only through COMPLETED or SKIPPED prerequisites; CANCELLED does not unlock descendants. Skip is limited to optional LOCKED/READY steps. Doctor completion requests another Visit-level route even when no new step became READY, covering existing independent siblings.

The step-ready event and ten-second cron call the same Visit-level method. `RoutingQueueRepository.findPending` includes PENDING/FAILED with retryCount below configured maximum. If there are no candidates, corresponding entries are marked FAILED and retryCount increments. Generic transaction errors are logged and swallowed; they do not automatically increment retryCount. Manual `POST /routing/process-now` requires `routing.process` and uses the pending queue. Exhausted entries are not automatically recovered by that API. No cancellation/reroute API was found using `reroutedFromId`; the schema field alone is not a functioning rerouting policy. An active assignment is intentionally not reconsidered.

The Visit lock plus conditional claim protects competing routing calls for the same Visit. There is **no unique active-assignment-per-Visit database constraint** and no global room workload lock across different visits. INFERRED: simultaneous visits may select the same room based on stale workload counts. This is a quality-of-allocation risk, not proof that one Visit gets two assignments via the guarded route. Other mutators do not consistently acquire the Visit lock. Actual isolation level, contention/deadlock rates and multi-process behavior are UNKNOWN.

## Regression baseline and extension seam

**VERIFIED (executed mock/pure tests)**: routing engine tests cover global minimum across independent READY steps, idle 0, `(1+2)*90 = 270`, room override, duplicate trigger, terminal visit and READY filtering. Strategy tests cover deterministic selection; room query tests characterize eligibility. Refer to [execution results](regression-test-matrix.md), not a live-database claim.

The exact future seam is candidate construction inside `routeNextForVisit`, `RoomAssignmentWorkload`, `RoutingCandidate`, and `RoutingStrategy.select`. A prospective adapter should provide external travel estimates outside a long-held database transaction, with explicit freshness/version/fallback, then be evaluated by a separate experimental policy. **UNVERIFIED design**: changing candidate fields, objective or eligibility requires a versioned research protocol, not silently modifying SYSTEM.

Preserve the baseline: one active assignment, all currently eligible READY step-room pairs, pre-arrival accounting, seconds, full-average in-service contribution, tie order, scanner eligibility until deliberately revised, and the physical arrival queue boundary. Guidance-only experiments must keep the selector unchanged. `travel + EWT` is not established as correct: room service continues during travel and queue order begins at arrival; see [benchmark research preparation](benchmark-baseline.md).
