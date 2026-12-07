# Repository audit before the final experiment

## Production sources

Paths below are relative to the repository root.

| Concern | Source | Finding |
|---|---|---|
| Assignment trigger and global enumeration | `Backend/src/modules/routing/routing-engine.service.ts`, `routeNextForVisit` | Locks visit, refuses completed/cancelled visits or any active assignment; enumerates all READY steps and every eligible room; creates WAITING assignment, marks step ASSIGNED, issues QR. |
| Exact pre-arrival accounting source | `Backend/src/modules/routing/repositories/visit-assignments.repository.ts`, `countWorkloadByRoom` | waitingCount counts status WAITING **and** CHECKED_IN; inServiceCount counts IN_PROGRESS. No RoomQueueEntry query. Completed/cancelled assignments excluded. |
| ETA and tie-break | `Backend/src/modules/routing/strategies/min-estimated-waiting-time.strategy.ts` | Global minimum `(waitingCount + inServiceCount) × (room.avgProcessTime ?? roomType.avgProcessTime)`. No other ETA terms. Tie: step display order, room sort order, step ID, room ID. |
| Room eligibility | `Backend/src/modules/rooms/rooms.repository.ts`, `findRoutingEligibleByRoomType` | Matching type, ACTIVE room, active doctor with confirmed covering shift, active QR scanner. Queue/workload capacity is not an eligibility filter. |
| VisitStep readiness | `Backend/src/modules/visits/visits.service.ts`, `resolveDependenciesAndCheckCompletion` | LOCKED steps become READY after prerequisites resolve. COMPLETED or optional SKIPPED can resolve a prerequisite; cancelled does not. Completing all resolved steps completes the visit. This experiment has mandatory completed steps only. |
| Active lifecycle | `Backend/src/modules/routing/repositories/visit-assignments.repository.ts`, `countActiveByVisit` | WAITING/CHECKED_IN/IN_PROGRESS all block another assignment for that visit. Both experiment policies retain that rule. |
| QR and check-in | `Backend/src/modules/check-in/check-in.service.ts`, `checkIn` | Validates token exists, unused/unexpired, device matches assigned room, assignment WAITING and step ASSIGNED; consumes token and changes both statuses to CHECKED_IN, appends physical queue in transaction. |
| Physical queue | `Backend/src/modules/check-in/repositories/room-queue-entries.repository.ts` | Append max position + 1 at check-in; manually reorderable; queue entry persists during service and is deleted on completion. A physical *waiting* count excludes the entry in service. |
| Start/complete service | `Backend/src/modules/doctor/doctor.service.ts`, `startExam`, `completeExam` | CHECKED_IN required to start; RoomRuntime enforces at most one service per room. Start moves both to IN_PROGRESS. Complete moves both to COMPLETED, removes physical queue entry, releases room and resolves visit dependencies. Doctor chooses a checked-in assignment; automatic FIFO is a research assumption. |

## Historical benchmark and AI experiments

`benchmark-scenario.generator.ts` provides five services, two rooms/service, ten-second arrivals, keyed ±20% durations, the three required DAGs and both profiles. It is reused unchanged. Same-service rooms have identical expected duration. Stable numerical IDs in the research adapter preserve ordering; step IDs are unique across patients.

The current, already locally modified `benchmark-runner.ts` delegates to `research-routing/research-episode.controller.ts`. That controller immediately enqueues at routing, contains no pre-arrival state, travel or QR event, and sorts its queue by READY timestamp then assignment sequence. It caps emitted events at 2,000. Its physical-wait metric is service start minus queued timestamp, not READY timestamp. P95 is nearest rank ceil(0.95*n)-1. Throughput uses finite-run duration and utilization sums busy time over that duration. Therefore its queue length must **not** be interpreted as a separate pre-arrival backlog.

The isolated simulator imports the original generator, seeded RNG and pure production selector, not the research controller or AI policies. Existing research-routing and AI-routing-lab code and artifacts are protected by pre-work hashes and never edited. No dashboard integration is attempted because those views are already under unrelated local development.

## Research equivalence boundary

The policy switch occurs only in candidate waitingCount: checkedIn + (includePrearrival ? prearrival : 0). In-progress is added once, including the full average duration as production does, rather than actual remaining work. Both policies receive the same eligibility, active-assignment guard, lifecycle, FIFO, exogenous samples and event order. No production module registration, API, schema, database access or package-script changes are made.

All simulated rooms are assumed ACTIVE, staffed and scanner-equipped throughout. Capacity is one concurrent service; assignment queues are unbounded. QR tokens are symbolic and valid at eventual successful check-in. `Backend/src/config/configuration.ts` and `.env.example` set the default lifetime to 1,800 seconds, exceeding the maximum configured 900-second delay. Custom shorter token expiry, refresh, failed scans, cancellations and no-shows are outside this experiment. Delays represent assignment-to-successful-check-in, not a prediction offered to the router. The simulator stores physical waiting entries separately from the in-service pointer; that pointer retains the active assignment until completion, corresponding to the production entry remaining present during service.

New event ordering processes simultaneous completion/check-in/arrival events before routing; routing uses stable patient order. S0 performs check-in synchronously before the next routing decision so zero travel does not create an ordering artifact in Policy B. Compared with the historical simulator, physical FIFO, explicit pre-arrival states and uncapped logs intentionally differ. No claim is made that S0 reproduces historical READY-priority queues, only that A and B coincide under S0.

## Preservation baseline

The repository was dirty before this task, including production-adjacent UI edits, benchmark-runner changes, package.json changes, research modules and historical final-multiseed config/summary changes. `protected-before.json` captures the **working contents at task start**, not Git HEAD. This is the correct baseline for proving this task did not overwrite the user's work. It covers routing, visits, check-in, rooms, doctor, schema/migrations, benchmark implementation, existing AI/research modules, research_rl and final-multiseed outputs. Final verification compares those hashes byte-for-byte.
