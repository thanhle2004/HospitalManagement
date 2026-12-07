# Concurrency and locking design

**PROPOSED / INFERRED outcomes, NOT TESTED for new policy.** Retain Phase 1B canonical order: SimulationRun (synthetic only) → Visit → Room → User → Device → DoctorAssignment → RoomRuntime → VisitStep → VisitAssignment → VisitToken → RoomQueueEntry. Sort/deduplicate each group; parameterize values. Visit owns workflow, assignment creation and RoutingQueue. Room owns physical queues, roster and runtime. Newly created audit/work rows inherit parent ownership.

Identity-only discovery precedes fresh transaction locks; revalidate Visit/Room/step/assignment/token relationships afterward. Never acquire a new Visit after Room. Multi-room cancellation discovers complete set, locks sorted set, aborts/retries if current graph adds a Room. New commands use local READ COMMITTED (not global change) and current reads; existing check-in locks all relevant rows before consistent reads. Deadline clock is a separate statement after lock acquisition. All retries restart transaction/discovery and resample time; at most three recognized contention attempts, controlled 503, existing doctor 409 behavior retained. No audit, notification or external side effect leaks from rolled-back attempts.

## Lock matrix

Abbreviations: V Visit, R sorted Room set, U staff User, D Device, DR duty, RT runtime, S step, A assignment, T token, Q queue by assignment. Parent ownership may protect child mutation without explicit child locking; if acquired, child locks follow canonical order. Auth-current-read linearization is specified in [security](security-and-audit-design.md), not a universal RBAC serialization guarantee.

| Operation | Locks / protected reads | Mutation boundary |
|---|---|---|
| Initial check-in | V→R→D→S→A→T→Q, then DB clock | Existing conditional consume/status/queue/log; deadline gate |
| Check-in replay | Same | No lifecycle mutation; no deadline-based expiration of checked-in patient |
| Assignment / scheduler expiration | V→R→RT→S→A→T→Q as needed | Expiry/suspension/routing removal/audit one transaction |
| Patient resume | V; current owner/session read | Visit + protected workflow/routing upserts/audit, no Room writes |
| Nurse resume | V→U; current nurse/permission read | Same; separate routing after commit acquires its own locks |
| Patient cancellation | V→all R→RT→S→A→T→Q | All retained history checked; cancel only legal unfinished state |
| Staff cancellation | V→all R→U→RT→S→A→T→Q | No IN_PROGRESS; history and unrelated runtime protected |
| Doctor start / completion | Existing V→R→U→RT→S→A→Q, current duty under R | Add active-Visit gate, retain existing CAS and workflow atomicity |
| Admin reorder | R only | Never acquires V; validates current queue and audits atomically |
| Routing / recovery | V→selected R→eligibility U/D; child writes through ownership | Same strategy; current Visit/retry gates, queue version checks |
| Config update | Actor U→config row id=1, then audit | Standalone transaction, never acquires V/R; config is leaf in this separate domain |
| Routing config read | No config row lock, coherent committed row via RC after clinical locks | Stores immutable computed deadline; overlapping update may serialize before/after read; no global serialization |
| Synthetic cleanup | Existing Run→sorted V→R→U→D→DR→RT plus children | New production commands reject synthetic before mutation; unchanged legacy cleanup protection |

Config row introduces no lifecycle lock group: no transaction locks it and then a clinical parent. Concurrent config reads do not block unrelated assignments; versioned updates/audits serialize only config writers. RoutingQueue and ActivityLog need no independent parent order because V/config ownership covers them; audit User FK uses already-held U for staff operations.

## Required race matrix

For every Rxx, future test T-Rxx must use independent Prisma clients/production commands, explicit lock barriers, observe actual database wait, run both meaningful orders and assert complete final graph plus audit counts. Time-only/restart cases use exact DB-clock controls/process boundary instead of inventing a second ordering. All outcomes below are **designed**, not PASS. `C`=initial scan, `E`=expiry, `R`=resume, `X`=cancel, `D`=doctor, `P`=routing. Failed business requests create no success audit; optional failure telemetry is separate. Mutation audits below mean exactly one per committed transition, not one per request.

| ID / initial state, operations and locks | First order | Reverse order / final state / API / audit |
|---|---|---|
| R01 WAITING/ASSIGNED near deadline; C vs E; V/R/D/children | C validates before deadline: CHECKED_IN+queue+used token; E no-op | E validates after deadline first: EXPIRED/SUSPENDED/READY, token absent, no queue; C 404 (or locked late 409 before deletion). One check-in success OR one expiry audit; late C never succeeds |
| R02 WAITING with deadline d; scan clock d−1ms/d/d+1ms, V/R | d−1ms initial success | d and d+1ms 409, no consume/log success; arrival before d but lock released after d rejects. A validation before d may commit after d. Assert clock sampling position, not request timestamp |
| R03 overdue WAITING; E1/E2; V/R | E1 commits suspension | E2 current state no-op; reversed actors same final EXPIRED, single audit, no token/queue |
| R04 overdue WAITING active; E/P; V then R | E first blocks P with suspended no-op | P first sees active WAITING allocation, no-ops; E then suspends. No replacement in either order; one expiry audit |
| R05 WAITING or CHECKED_IN/IN_PROGRESS; E/start; V/R/U | On WAITING, E can expire and start rejects | On WAITING start first 409, E expires; on CHECKED_IN start may succeed and E no-ops in both orders; IN_PROGRESS never expired. Assert runtime owner; expiry audit only WAITING case |
| R06 SUSPENDED version v; two resume actors; V/U | First resumes, writes one READY work set/version v+1 | Second authorized request for v returns applied=false current state (200) if same generation; independent route creates <=1 active assignment. One resume audit; all actor combinations |
| R07 overdue active waiting; R/E; V/R | R before E rejects VISIT_NOT_SUSPENDED | E first creates suspension/version; a command carrying old version conflicts; a fresh read+resume with new version succeeds. Old expired token stays deleted; audit E plus R only if freshly authorized intent |
| R08 SUSPENDED v; R/X; V and cancellation Rooms | R wins: X carrying v conflicts, refreshed X may cancel new WAITING if eligible | X wins: R terminal conflict. Final active OR cancelled for original same-version race; fresh cancellation removes pending/new assignment token/queue. No resurrection; respective audits only |
| R09 never-started WAITING; patient X/C; V/R | X first cancels/token deleted, C rejects | C first succeeds; X still legal (checked in does not mean started), cancels queue/token; final CANCELLED and no runtime. Audit X plus check-in success only if scan won |
| R10 CHECKED_IN never-started; patient X/start; V/R/U | X first cancels, doctor 409 | Start first sets startedAt and runtime, X409 EXAM_ALREADY_STARTED; final IN_PROGRESS with correct queue/runtime. Only winner transition/audit |
| R11 IN_PROGRESS with future unfinished step; staff X/completion; V/R/U | X first rejects EXAM_IN_PROGRESS; completion advances | Completion first commits history; X may cancel remaining workflow if Visit still active, otherwise terminal409. Preserve completed exam, release only own runtime; cancellation audit only if accepted |
| R12 active unassigned READY; staff X/P; V/R | X first clears work, P no-op | P first creates WAITING; X then cancels it and token; final CANCELLED, no active/queue. One cancel audit, routing decision may predate it |
| R13 SUSPENDED with stale pending hint/row; P/cleanup; V | P validates suspended: no allocation, prunes stale work under V | Suspension cleanup first deletes row; P stale hint no-op. No resume audit/new QR; repeat listener/cron/manual/direct route all tested |
| R14 resumed Visit/new WAITING; old QR/new QR scans; V/R/D | Old token lookup missing→404; new valid scan succeeds | New scan first does not make old QR valid; same old404. One new assignment success log, no expired-assignment queue or token resurrection |
| R15 new route vs config update; V/R; U/config | Creation reads old committed config then stores old-duration deadline | Update commits before read→new duration. Overlap after read may still commit old deadline. Never mixed row/retroactive rewrite; config audit once, assignedAt/deadline delta exact |
| R16 overdue WAITING; worker/process restart | Crash before expiration commit leaves WAITING discoverable | Crash after commit leaves EXPIRED/SUSPENDED and audit; restarted worker no-op. Assert no intermediate token/status state and no repeated audit |
| R17 many overdue Visits/two scheduler instances; per-V/R | Either instance wins each Visit; others no-op | Different room B commits while A held; one expiration each; partial batch failure leaves failed candidates retryable, later candidates progress. Bounded transactions, no global lock |
| R18 response loss after E/R/X commit; V | Drop response, retry same suspension/version | Returns no-op/current state or controlled stale conflict if later transition occurred; never another audit/assignment or overwrites reason. Delay old R through a second suspension to test ABA rejection |
| R19 overdue WAITING A and checked-in queue B in same room; E/reorder; R | E releases A workload without creating queue; reorder B succeeds | Reorder B first then E same valid result. Targeting A with no queue is404; one expiry audit and accepted reorder audit only; unique Float positions |
| R20 synthetic Visit/Patient vs production E/R/X and teardown; Run/V/R | Production operation rejects synthetic with no mutation; cleanup may proceed | Cleanup first removes identity→not found; no production lifecycle audit/EXPIRED state. Also mismatched synthetic markers fail closed; preserve legacy actor behavior |
| R21 checked in before d, used token valid at t>d; replay/E; V/R/D | Replay returns existing CHECKED_IN/IN_PROGRESS; E no-op | E first no-op; replay succeeds if token unexpired/current authorization. At token expiry+1ms409; token equality still valid; completed409. Original one success log/unchanged queue |
| R22 IN_PROGRESS, future READY; completion/X/P; V/R/U | Completion→X→P: completion preserved, cancellation clears work, P no-op | P before completion no-op; X before completion409; completion→P→X creates then cancels new WAITING; if next doctor start intervenes X409. Last-step COMPLETED rejects X. Enumerate all six permutations, final legal graph/audits, never duplicate allocation |

Additional validation: unauthorized actor races against revocation before final validation; failure-audit rollback; failed-route stale bookkeeping vs resume/cancel/reset; suspend vs add/skip; existing scanner relocation and shift races. Unknown/deployed corruption is not repaired by these policies.

```mermaid
sequenceDiagram
  participant S as Scanner
  participant E as Expiration worker
  participant DB as MySQL
  S->>DB: Visit then Room and required record locks
  E->>DB: Wait for same Visit
  S->>DB: Separate UTC clock read and current predicates
  S->>DB: Commit valid check-in or roll back late rejection
  E->>DB: Acquire locks, reread status and clock
  E->>DB: No-op CHECKED_IN or atomically expire WAITING
```
