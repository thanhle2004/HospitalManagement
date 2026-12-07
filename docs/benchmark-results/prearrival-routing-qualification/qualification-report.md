# Research benchmark qualification

Date: 2026-11-01. **Qualification PASS. Conditional GO for a separately approved efficacy phase; NO-GO for execution until the revised protocol and proposed harm limits are approved. Hybrid feasibility remains INCONCLUSIVE.**

## What was implemented

Standalone code in `Backend/src/modules/simulation/prearrival-routing-qualification/`, without Nest registration, database access, API/schema changes or production edits:

- `policies.ts`: five existing selectors with per-episode state; stable service identity for Round Robin; physical Q+I for Shortest Queue and observation-based Least Utilised; independent seeded RANDOM stream. SYSTEM B sees P+Q+I; C excludes only P.
- `simulator.ts`: A_READY immediate/READY-priority, A_FIFO immediate/FIFO bridge, B_PREARRIVAL and SYSTEM-only C_NO_COMMITMENTS. Explicit WAITING/QR/CHECKED_IN/IN_PROGRESS/COMPLETED lifecycle, one active assignment, prerequisites, deterministic batching and full-drain metrics. No active reassignment. Symbolic successful tokens do not enter physical queues before check-in.
- `replay.ts`: independent reconstruction of all lifecycle events, assignment exclusion, prerequisites, token ordering, queue discipline, durations, records, decisions, room integrals and metrics.
- `diagnostics.ts`: event-derived commitment/physical-queue imbalance, idle-with-commitments, check-in delay and drain diagnostics. Diagnostic processing never influences routing.
- `prepare.ts`, `qualify.ts`, `supplement.ts`, `verify-archive.ts`: guarded qualification, seed reservation, run ledgers, preserved traces, post-run reconstruction and protection checks. There is no development/holdout execution entry point.

Mean/P95 physical wait, mean/P95 patient LOS, READY-to-service, throughput, measured room utilization, per-room commitments/queue integrals and event-level peaks are exported. Run logs are uncapped. Selection timing is excluded from deterministic result comparison; every modeled event, record, action and metric must match exactly for repeated runs.

## Validation evidence and caps

**89 small simulation invocations total**, including historical/PA reference calls, malformed-input attempts and the initial failed comparison; each has at most six patients. **Exactly 24 pilot runs**, 100 patients each, 12 matched pairs. No development efficacy run, holdout input generation or holdout outcome inspection occurred. Fixture count is cumulative across retry, not reset after failure.

The main suite passed 39 named checks. Supplemental checks extend hidden-future invariance to all five policies, explicitly collide completion/check-in/arrival times, test simultaneous completions and reject damaged traces. Evidence: `fixture-results.json`, `execution-progress.json`, `supplement-validation.json`, `pilot-validation.json`, `archive-reverification.json`.

Validated: persistent RR rotation across visits/READY sets; Least Utilised observation history and per-run resets; valid-only RANDOM with independent streams; exact workload accounting; SYSTEM tie-breaks; wrong/absent/reused token rejection; QR before physical enqueue; check-in-order FIFO with reversed arrival/check-in order; READY-priority versus FIFO witness; DAG validation/unlocks; no duplicate assignment or room occupancy; deterministic event ordering; full completion; immutable paired input; hidden-future invariance; independently reconstructed P95 and LOS/physical wait distinctions.

All five policies matched current historical controller metrics on small immediate/READY fixtures. This is current-source parity, **not reproduction of every archived 900-row trajectory**. B/C match unchanged PA reference metrics for all three DAGs. A_FIFO and zero-delay B agree on normalized events/actions/metrics for every policy, both in small fixtures and pilot. Immediate arms omit symbolic QR markers; normalization also omits the zero-duration symbolic pre-arrival peak. Positive-delay pilot repeated results match exactly. No pilot policy ranking or efficacy inference was calculated.

One early assertion required exact floating equality after converting mean seconds back to milliseconds: 47966.66666666667 versus 47966.666666666664. The assertion was corrected to an absolute 1e-7ms tolerance. **No simulator/policy change** was made to rescue that result. `qualification-failure.json` preserves the attempt (42 small invocations, zero pilot runs); completed checks were checkpointed. Two additional invocations repeat the failed comparison under the corrected assertion, counted in the total. `attempt-start-42-0.json` records source hashes before resumed execution. Original qualification config/seed hashes remained frozen. Supplemental and postprocessing sources were added afterward; they do not modify pilot simulation code.

Protected working-tree verification checked **32,316 files /1,471,831,811 bytes**, including production source, Prisma schemas/migrations, existing benchmark/research implementations and research artifacts. Main-suite before/after and subsequent archive checks found **zero content changes**. This is working-tree preservation, not signed historical provenance. The existing unrelated dirty checkout was retained.

## Measured resources

From `pilot-timing.json` and `runtime-estimate.json`:

| Quantity | Measured value |
|---|---:|
| Pilot simulations | 24 |
| Mean/max simulation CPU per run | 129.58 /423ms |
| Mean/max simulation + independent replay + compression CPU | 157.50 /470ms |
| Mean/max compressed input + complete result | 40,699.75 /46,909 bytes |
| Tracked qualification-body CPU, including failed attempt and supplemental checks | 45.719s |
| Successful main qualification wall time | 28.88s |
| Peak RSS recorded by successful qualification/supplement | 404,512,768 bytes (385.8MiB) |
| Artifact size at main-suite completion | 9,911,867 bytes |

The CPU total excludes preparation, process startup/typechecking and later archive/hash/report work; it is not claimed as total computer/task CPU. First failed attempt recorded CPU but not peak RSS. Windows resourceUsage provides process peak RSS for completed measured runs. Per-run CPU includes policy/scheduler work, replay, serialization/compression; whole-directory hash checks and future global statistics/figures are additional. Wall time and summed user+system CPU differ and must not be conflated. Final directory size and current source hashes appear in `delivery-manifest.json`.

Full **26,880-run** projections from pilot:

- Mean-cost arithmetic: **1.176 CPU-hours**; maximum observed per-run cost applied everywhere: **3.509 CPU-hours**.
- Twice the maximum-cost projection: **7.019 CPU-hours**, leaving about 0.98h inside the 8h cap for orchestration/global statistics/figures. This is a conservative planning scenario, not a confidence bound.
- Ten-times-maximum stress projection: **35.093h**, outside the cap. Unmeasured adverse conditions can still force STOP.
- Stored complete compressed inputs/results: **1.094GB mean-based /1.261GB max-based**, below the 5GiB cap with room for manifests/reports. Memory is below 2GiB for serial execution; no multiplier from parallel workers is assumed.

**Budget feasibility: plausible GO for serial execution within 8 CPU-hours, with a live hard cap and projected-overrun stop.** The pilot intentionally prioritizes invariant coverage, spans both profiles/all DAGs/all load values and includes zero/short/long delays, but is not a representative random sample of all efficacy cells. JIT warmup, OS CPU accounting granularity, larger output counts, analysis costs and storage performance limit extrapolation. Do not interpret 1.176h as a promise or use extra seeds because execution looks cheap.

## Scientific revision and unresolved approval

The [revised design](revised-experiment-design.md) replaces the 4,680-test efficacy grid with **three research-question-driven primary hypotheses**, Holm familywise alpha .05, seed-level domain aggregation and independent holdout confirmation. Every other ranking/interaction is exploratory. Safety remains demanding: a separate simultaneous gate across **365 harm constraints** for one frozen nominee, rather than hiding cell harm after reducing efficacy multiplicity.

New proposed limits include pooled P95 patient LOS ≤+2% **and** ≤+60s, and explicit per-cell relative-plus-absolute limits. They are proposals for review, not historical HYB-1 rules or clinically validated tolerances. Existing HYB-1 benefit/tail thresholds are retained. No efficacy outcomes were used to choose margins or domains.

Next approval must explicitly cover the revised primary domains, nomination rule, new patient/cell harm margins, 6,720-run development budget and whether to authorize a subsequently locked 20,160-run holdout only if development gates pass. Prefer development-only approval first, followed by a frozen-plan review before opening holdout. No additional qualification pilot capacity remains. No Hybrid/AI policy, production change, training, commit or push is included.

## Exact stop gates

Stop on any invalid action, QR/FIFO/DAG/assignment violation, non-determinism, incomplete drain, non-finite metric, exogenous mismatch, protected-content change, seed-role overlap or hash-lock failure. Qualification totals may not exceed 100 small invocations/24 pilot runs, 30 CPU-minutes, 2GiB RSS or 250MiB artifacts. Stop on projected efficacy overrun before exceeding 8 CPU-hours/2GiB/5GiB. No outcome exclusions or increased seed counts. No fallback may conceal an invalid action.

Efficacy cannot start without approval of the revised plan and new tolerances. No successful development nomination means stop before holdout. Confirmation failure or unresolved safety uncertainty means FAIL/INCONCLUSIVE and stops future hybrid progression. A favorable mean alone is insufficient. The current recommendation is GO for review and proposed development, **STOP after this qualification deliverable**.
