# Lifecycle parity audit — source inspection, not fresh test certification

## Required contract

| Concern | Production / inspected research behavior | Qualification requirement |
|---|---|---|
| DAG | Visits service resolves prerequisites; optional SKIPPED can satisfy dependencies; cancellation cannot | Mandatory completed-only DAGs in core study; reject cycles/missing dependencies; never unlock on cancellation |
| Eligibility | ACTIVE compatible room, staffed by eligible active doctor/covering shift, active scanner | Fixed always-eligible rooms in controlled study; identical candidate set for all policies; no queue-length admission cap |
| Assignment | Visit lock and atomic claim; one WAITING/CHECKED_IN/IN_PROGRESS assignment | Equivalent single-thread event invariant; no reassignment while active |
| WAITING | Assigned before room arrival; included in production workload | Separate commitment set, never physical queue |
| QR | Token existence, unused, expiry, device/room, assignment and step status checks | Symbolic valid token per assignment, consumed exactly once at successful check-in; reject wrong-room/duplicate/early transitions in fixtures |
| CHECKED_IN | Append physical queue at scan; entry persists during service | Queue holds waiting only, separate active pointer; counts sum once; waiting→active does not create/remove commitment |
| Service | One room runtime; CHECKED_IN→IN_PROGRESS→COMPLETED | Start only checked-in queue head; complete matching active assignment; release and unlock before further routing |
| FIFO | Production supports manual ordering and doctor choice | Strict check-in FIFO is a controlled assumption; do not claim complete operational parity |
| Rerouting | Completed work may expose new READY options; active visit cannot be assigned again | Route after completion/dependency resolution only; no opportunistic reassignment or simultaneous patient services |
| Event ties | Production has concurrent transactions; PA batches completion/check-in/arrival then patient-order routing and FIFO start | Freeze explicit total ordering and zero-delay behavior; label deterministic serialization assumption |
| Accounting | `(P+Q+I) × expectedSeconds`, full expected duration for active service | B preserves formula/ties exactly; C changes only P term; no residual-time or travel forecast substitution |

Production paths: `Backend/src/modules/{routing,visits,check-in,doctor,rooms}/`; PA implementation: `Backend/src/modules/simulation/prearrival-research/simulator.ts`.

## Algorithm adapter risks

SYSTEM delegates `min-estimated-waiting-time.strategy.ts`: ETA, display order, room sort order, numeric step ID, numeric room ID. New adapters must preserve that ordering, including tied sort orders.

SHORTEST_QUEUE historical source minimizes **physical waiting + in service**, not waiting alone. In pre-arrival arms retain that observation, excluding outstanding WAITING commitments. Explicitly call it SQ(Q+I). A separate commitment-aware SQ would be an extra algorithm and is outside this plan.

ROUND_ROBIN source key actually contains `visitStepId:roomId` pairs, despite its room-set-oriented comment. Historical controller maps step IDs to reusable service indices, so rotation persists across patients. PA maps step IDs uniquely per patient; naively reusing those IDs resets the key and destroys rotation. Proposed research adapter supplies stable service identity to RR, maps selection back to the current visit step, and retains historical candidate ordering and one instance per run. Test repeated patients, changing READY sets, room-set changes and resets. This defines parity with the historical implementation, not a new global-room-cycle policy. Never modify the production strategy to repair the adapter.

LEAST_UTILISED records busy/total observations at candidate evaluation, with busy defined by physical Q+I>0 for historical parity. It is not time-weighted measured utilization. Preserve per-candidate update behavior and tie ordering; do not deduplicate observations silently. One instance per run; diagnostic shadow calls require cloned state or separate instances.

RANDOM selects uniformly from valid step-room actions, not uniformly over rooms or services separately. Use its own seeded routing stream; never consume duration/delay streams from the routing loop. Stable action ordering is part of reproducibility.

## Comparison identification

- Archived A uses immediate enqueue and READY-priority service. B uses positive assignment-to-check-in delay and physical FIFO. A→B is a **compound model contrast**, not a pure accounting effect.
- Add A-FIFO bridge: same immediate enqueue, same event serialization and physical FIFO as the new model. First qualify A-FIFO against B at S0 for all five algorithms (events normalized to ignore zero-time symbolic QR markers).
- A→A-FIFO estimates queue-order/model-serialization differences within the qualified harness, subject to archived-source parity limits.
- A-FIFO→B at positive delay estimates the modeled check-in-delay lifecycle effect, including its induced routing trajectories. It does not isolate room concentration or step-order mediation.
- B→C changes only SYSTEM's P accounting; early assignment, QR, eligibility, event order and FIFO remain identical. Run C for SYSTEM only; other four policies have the same definitions and need no duplicate C runs.

## Required validation before efficacy

Hand-calculated one/two-room fixtures; all DAGs; no duplicate active assignment; dependency eligibility; exact expected-work counts; QR consumption and FIFO; out-of-order positive check-in delays; simultaneous arrival/check-in/completion; tied IDs/sort orders; stalled or incomplete run rejection; zero-delay B=C and A-FIFO=B; independent replay from complete uncapped events; deterministic identical reruns; input immutability and hash equality; no cross-run policy state; policy choices invariant to hidden-future mutations at fixed observed state; independent RNG consumption. Require all visits and 500 service records in every 100-patient run.

Per-room commitment/queue/busy areas must be updated at every state change, including zero-time peaks. Existing PA max counts are snapshots after routing, and must not silently become new continuous-event maxima. Name both if retained. Audit patient LOS and physical wait independently; check ΔmeanLOS=5×ΔmeanPhysicalWait only where the fixed five-service, paired-work and zero assignment-gap assumptions hold. READY-to-service overlaps other patient activities and is not an additive LOS component.

Cancellation, optional skips, failed/expired scans, variable staffing, room-dependent travel, multi-server rooms, manual queue changes and transaction-race equivalence remain excluded. No deployment parity claim follows from passing these tests.
