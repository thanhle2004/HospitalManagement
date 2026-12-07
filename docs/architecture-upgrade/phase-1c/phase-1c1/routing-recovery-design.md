# RoutingQueue recovery design

Current findings **VERIFIED FROM SOURCE**; all changes **PROPOSED**. No recovery/process interruption experiment was run in Phase 1C.1.

## Existing foundation and gaps

`VisitsService.create`, addAdHocStep and resolveDependenciesAndCheckCompletion already insert RoutingQueue in the workflow transaction; Doctor completion passes its own transaction into the resolver. Existing independent READY siblings retain their queue rows. Routing creates assignment/token and deletes the selected step queue in one transaction. Completion's ready event is therefore a latency trigger, not the only record of pending work. Preserve this foundation; do not add an outbox.

`processPendingQueue` runs every ten seconds, loads all PENDING/FAILED rows below `routing.maxRetryAttempts` (default 5), groups Visits, then calls routeNextForVisit. `markProcessing` exists but engine does not call it. No-room failure increments retryCount; generic caught transaction errors are logged and returned without failure bookkeeping. No batch cap, due-time/backoff, exhausted-reset endpoint or current SUSPENDED exclusion exists. Manual process-now shares the below-limit filter. Its processed count is queue candidates, not successful assignments. Existing code can select all READY siblings after dispatch, including one whose queue was exhausted; exhaustion is not a universal central gate today.

## Recommended behavior

Keep one queue row per READY step and Visit-owned short routing transactions. Central route entry must check active Visit, synthetic policy separation, zero active assignment and consistent READY/dependency evidence. A SUSPENDED/CANCELLED/COMPLETED Visit never routes from listener, cron, process-now, direct service call or operational retry. Suspension/cancellation deletes pending rows; stale worker hints revalidate and no-op. Completion clears leftover routing rows if terminal. Resume rebuilds READY work under Visit lock with unique-key upsert; ordinary enqueue is still atomic with advancement. Add/skip reject suspended Visits.

New production retry budgets/backoff/operator recovery also exclude synthetic traffic, not just expiration. Keep existing synthetic direct/periodic recovery semantics in an explicitly separate compatibility branch with the current simulator callers; do not silently apply the new Visit-wide exhaustion gate or backoff to a synthetic run. Production candidate discovery excludes both synthetic markers, and new operational recovery endpoints reject them. Shared lock/terminal safety remains common. Future synthetic policy-aware recovery is separately versioned and approved.

All triggers honor the same retry policy. To preserve the original selector over **all READY step-room candidates**, recommend a conservative **Visit-wide dispatch gate**: if any current READY work is exhausted, block automatic routing for that Visit until explicit recovery; if work has future nextAttemptAt, wait until all its pending READY work is due. Do not filter out an exhausted cheaper step and silently route a different candidate. Once dispatched, keep candidate construction, scoring and ties unchanged. This can delay healthy siblings, a deliberate operational trade-off requiring O16 approval, not an EWT change. Alternative per-step eligibility filtering needs separately approved policy/characterization. One active assignment still blocks routing without consuming retries.

Bounded discovery: at most 100 queue hints, stable due/enqueue/step ordering, group Visit IDs, cap concurrent Visits at 4 initially; revalidate due/limit inside Visit lock. Cursor/wrap prevents poisoned oldest rows starving the whole queue. Ten-second recovery cadence remains separate from 15-second expiration cadence. The fixed caps are proposed starting limits, not capacity evidence.

Successful assignment/token/deadline creation and selected queue deletion stay atomic. Expected no-room outcome records FAILED, retryCount+1, lastAttemptAt, nextAttemptAt and version+1 inside the attempt transaction. Proposed retry delays 10,20,40,80 seconds, then exhausted at attempt 5; keep existing configurable maximum, validate positive bounded value. Notify operator once on exhaustion, not every poll. Exhausted rows remain stored and observable indefinitely until intervention, suspension or termination; no scheduled reset.

For unexpected transaction failure: whole-transaction contention helper first performs its existing maximum three attempts. Those attempts are one logical routing attempt, not three business retry-count increments. After rollback, a separate short Visit-owned transaction may record one failure **only** if Visit remains active/no active assignment, the step remains READY, and captured `(Visit.lifecycleVersion, queue.enqueueAt, queue.version, retryCount)` still match. Increment queue version on every failure result/reset. If state changed, discard stale bookkeeping. If DB is unavailable or bookkeeping/audit fails, leave original durable work eligible and log sanitized failure; retry later. No successful assignment can be paired with a stale FAILED write. Audit storage failure does not delete work. Tests must prove these predicates before activation.

Do not persist PROCESSING for new attempts; Visit locking already excludes competing mutations. For legacy PROCESSING, an authorized reconciliation under Visit lock first waits for any current holder, validates no active assignment/READY state, and moves it to PENDING with audit. In a fully upgraded deployment no queue lease is needed; don't resurrect legacy state while old worker binaries may still be running.

Operational endpoint requires explicit `routing.recover.hospital`, reason and expected queue versions. Under Visit lock, require the request to cover all currently exhausted READY entries (bounded maximum 100; larger graphs require reviewed batch recovery), then only active, production, READY/no-active-assignment exhausted entries can reset retryCount/lastError/nextAttemptAt and increment version. Do not revive cancelled/suspended/completed Visits. Return 202 accepted with current derived routing state; other non-exhausted work can still be RETRY_SCHEDULED and routing may still find no room. Duplicate same expected versions returns already-accepted/current status if matching audit proves reset, otherwise stale conflict. No forced room selection, algorithm override or automatic Visit resume.

## Crash windows and completion semantics

| Interruption point | Durable state / recovery |
|---|---|
| Before completion commit | Entire completion/runtime/queue advancement rolls back; no success claimed |
| After completion commit, before event | Completed exam plus READY pending rows already durable; cron resumes after restart |
| During routing before commit | Assignment/token/queue changes roll back; original work remains |
| After routing commit, before response/notification | Assignment exists, selected work gone; duplicate dispatch sees active assignment and no-ops |
| After failed attempt before failure bookkeeping | Work remains at previous attempt metadata; bounded retry on future worker, possibly repeats logical attempt; no guaranteed attempt telemetry exactly-once |
| After exhaustion commit before alert | Exhausted row and audit survive; operational read exposes it even if alert lost |
| Suspension/cancellation before recovery gets Visit | Stale work cannot produce assignment; no-op/prune only under ownership |

Recommend completion response option C: business completion success retains existing two-field body/status; follow-up progress exposed by authoritative Visit read. B adds explicit pending field to response but may be stale immediately and requires wider client change. A retains postcommit rejection but obscures completed care. O17 must approve changed failure semantics. Routing is critical business work with durable recovery obligations, not optional telemetry; only its immediate dispatch is nonessential to the already-committed completion response. No guarantee of eventual assignment without an eligible room, healthy DB and operator action on exhaustion.

Unversioned admin reorder and best-effort notifications remain deferred. Existing Float precision rejection remains. New lifecycle endpoints require no-store reads and observable notifications, but 1C.3 does not become a general messaging, socket security or queue API rewrite.
