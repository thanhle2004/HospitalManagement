# Phase 1B lifecycle invariants

Reviewed 2026-11-26 against the current implementation. Enforcement is scoped to the inventoried application writers and current schema, not arbitrary SQL clients or pre-existing corrupt data. The application does not configure global SERIALIZABLE isolation.

## Enforcement matrix

| ID | Existing invariant | Enforcement after hardening |
|---|---|---|
| I-01 | At most one active assignment per Visit | Transaction-enforced: Visit lock shared by routing, check-in, doctor, no-show, skip/ad-hoc and synthetic teardown. Routing checks active WAITING/CHECKED_IN/IN_PROGRESS before conditional READY claim and creation. No cross-step database unique constraint exists. |
| I-02 | One queue entry per assignment | Database-enforced unique visitAssignmentId; transaction-enforced initial check-in and replay recognition. |
| I-03 | Unique room positions | Database-enforced unique(roomId, position); transaction-enforced Room lock for append/reorder/dequeue. |
| I-04 | WAITING is pre-arrival, no physical queue | Application/transaction-enforced: only successful check-in creates AUTO_CHECKIN queue; routing creates WAITING without physical enqueue. |
| I-05 | CHECKED_IN has a corresponding queue | Transaction-enforced check-in/status/audit/queue atomicity; doctor/retry fail closed on missing or wrong-room queue. No schema CHECK constraint relates status to queue. |
| I-06 | IN_PROGRESS agrees with runtime | Transaction-enforced Room ownership, current assignment/status/queue validation, runtime CAS and conditional status updates. |
| I-07 | One in-service patient per room | Transaction-enforced Room lock + runtime ownership + IN_PROGRESS guard; database unique runtime pointer alone is insufficient. |
| I-08 | Completed assignment never rewinds | Transaction-enforced current-state predicates and terminal Visit checks. Duplicate doctor completion returns 409; completed check-in retry returns 409. |
| I-09 | Cancellation leaves no orphan queue | Transaction-enforced no-show deletion of affected assignment queues/tokens/routing entries and matching runtime references. |
| I-10 | Dependency rules preserved | Application resolver with transaction-enforced Visit ownership; only COMPLETED/SKIPPED resolve prerequisites; only LOCKED becomes READY. Cancelled prerequisites do not unlock descendants. |
| I-11 | Visit/step/assignment/room/queue/runtime relationships agree | FKs enforce existence; transaction-enforced parent ownership and identity revalidation enforce lifecycle/room equality. FKs alone cannot enforce these equalities. |
| I-12 | Failure before commit leaves no partial writes | Database transactions include queue audit, token consumption, transitions and runtime CAS. Post-commit follow-up errors are explicitly a different boundary. |
| I-13 | Retries do not duplicate successful lifecycle transitions | Check-in returns committed replay without another success log/event; doctor start/complete reread expected status and reject duplicates; routing under Visit lock no-ops on active assignment. Repeated intentional reorder remains a new administrative action, not lifecycle replay. |
| I-14 | Reorder leaves lifecycle unchanged | Application write set is position/source plus ActivityLog, under Room lock; it cannot recreate a deleted entry. |
| I-15 | Check-in does not double-count EWT workload | Unchanged workload repository counts WAITING and CHECKED_IN in the same waiting term. Physical queue is not an additional term. Real Phase 1A regression compares counts before/after. |

## Legal transitions retained

- Visit: CREATED → WAITING at creation; terminal COMPLETED only when all steps resolve; CANCELLED only through the existing no-show path. Doctor start still does not set Visit IN_PROGRESS.
- Step: LOCKED → READY when dependencies resolve; READY → ASSIGNED by routing; ASSIGNED → CHECKED_IN; CHECKED_IN → IN_PROGRESS; IN_PROGRESS → COMPLETED. Optional LOCKED/READY → SKIPPED remains supported.
- Assignment: WAITING → CHECKED_IN → IN_PROGRESS → COMPLETED. Existing visit-wide no-show cleanup can cancel nonterminal assignments only when its triggering step still has a WAITING assignment.
- Queue: append at successful check-in; retain during service; remove on completion/no-show/fixture teardown. Reorder keeps fractional positions and its existing relative-neighbor meaning.
- Runtime: idle → selected assignment at successful start; release only the current matching assignment at completion; no-show/teardown clear only references belonging to their affected assignments. Version changes are checked or incremented transactionally.

A doctor may still select any eligible checked-in patient, including a non-first queue entry. No FIFO or clinical priority rule was added. There is no public generic cancellation, reassignment or full-queue replacement command in the inspected production sources. The schema's reroutedFrom field is not such a command.

## Concurrent outcomes defined before execution

| Operations / first serialized operation | Legal outcome |
|---|---|
| Check-in then no-show | Check-in succeeds; trigger no longer WAITING, so no-show returns false. |
| No-show then check-in | Cancellation commits; token removed; scan rejects without resurrection. |
| Check-in then start | Both can succeed, final IN_PROGRESS. |
| Start before initial check-in | Start rejects 409; check-in can then succeed. |
| Two starts same assignment | One start; other rejects 409. |
| Two starts different patients, same room | First valid start owns runtime; other rejects 409. No queue-head policy involved. |
| Start or completion versus no-show on that same checked-in/in-service trigger | No-show returns false in either order under the existing WAITING-only criterion. Testing a fabricated generic cancellation would change policy. |
| Cancellation of another WAITING Visit versus start in same room | Both can succeed; cancellation must preserve the other patient's runtime owner. |
| Duplicate completion | One completion and one workflow advancement; duplicate rejects 409. |
| Completion versus independent routing | Earlier routing may no-op while old assignment is active; completion event/queued recovery can then route. After completion, competing routes create at most one active assignment. |
| Completion then next-patient start | Both succeed; runtime belongs to next patient and is not cleared again. |
| Next-patient start before completion | Start rejects busy-room 409; completion releases old owner. |
| Reorder then check-in or another reorder | Each recomputes against current locked queue; unique positions and complete audit/mutation. |
| Start then reorder of that patient | Reorder rejects 400; no audit for a failed intervention. |
| Reorder then start | Reorder commits and start can follow; lifecycle and position remain consistent. |
| Skip then routing | Optional step is SKIPPED, no assignment created for it. |
| Routing then skip | Step is ASSIGNED; skip rejects 409. |
| Ad-hoc addition then last-step completion | New dependent step prevents premature Visit completion; resolver unlocks it according to existing rules. |
| Last-step completion then ad-hoc addition | Visit is terminal; addition rejects existing 400 policy. |
| Shift end then start / selected-room routing validation | Start rejects 403; routing must re-evaluate or leave pending/failed routing with no ineligible assignment. |
| Synthetic teardown versus scan | Scan first may commit then be cleaned; teardown first makes scan reject. No orphan runtime/queue and no synthetic run/Visit remains. |

## Limits and policy questions

The relative-ID reorder API has no client version. An old request whose IDs remain valid is indistinguishable from a new intention and is applied to current queue state. No new API version field was invented. Float precision exhaustion fails before mutation; rebalance remains future work.

Existing no-show triggering does not check elapsed expiry itself; the internal caller decides when to invoke it. No scheduled caller, timeout change or new cancellation policy was added. Phase 1C should decide whether a public cancellation/reassignment/no-show policy is needed, rather than infer it from cleanup code.

Completion and next routing remain separate commits. Notifications are best effort. A critical routing-handler rejection can be reported after completion already committed; pending RoutingQueue and existing cron are the recovery mechanism, not durable event delivery. Failed/over-limit routing entries still require operational attention. Source contracts, real database tests, injected faults and untested deployment conditions are separated in the other reports.
