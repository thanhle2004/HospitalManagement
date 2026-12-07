# Phase AI-5B — Paired Heuristic Routing Experiment

## Verdict

**NO HEURISTIC IMPROVEMENT.** None of the four alternative strategies achieved the predeclared development requirement of at least 2% lower pooled mean physical room-queue waiting. Confirmation was therefore not authorized and the 60 confirmation scenarios were not executed.

No AI model was trained and no research heuristic was deployed.

## Frozen protocol

The protocol fixed twelve workflow/profile/allocation cells, three development scenarios per cell, five reserved confirmation scenarios per cell, 100 patients per scenario, strategy definitions, tie-breaking, estimands, gates, bootstrap analysis, and stop rules before execution.

The development estimand was:

`100 × sum(heuristic mean wait − SYSTEM mean wait) / sum(SYSTEM mean wait)`

The mean-wait gate required at most −2%. The corresponding pooled P95 estimand had to remain at or below +2%. Every strategy also required zero invalid actions and 500 completed physical waiting observations per scenario.

## Residual estimator

Service duration follows `D ~ Uniform(0.8E, 1.2E)`. Given that a service is still active after elapsed time `e`, expected remaining duration is:

- `E − e` when `0 ≤ e < 0.8E`.
- `(1.2E − e) / 2` when `0.8E ≤ e < 1.2E`.
- Zero, with an out-of-support diagnostic, when `e ≥ 1.2E`.

Room workload is the sum of conditional expected remaining active work and queued expected work, divided by capacity. Current simulator rooms have capacity one. The estimator never reads sampled durations, `endsAtMs`, future arrivals, or the future event queue.

## Development execution

All 180 planned scenario–strategy runs completed:

- 36 SYSTEM.
- 36 existing Round Robin.
- 36 Residual Workload ETA.
- 36 Projected Workload.
- 36 Conditional Round Robin/SYSTEM.

Every valid run completed 100 patients and 500 service-wait observations with zero invalid actions. Scenarios were paired by identical materialized scenario hash, arrivals, service durations, workflow, processing profile, room allocation, and patient count.

One preliminary SYSTEM invocation completed before a post-run instrumentation assertion discovered that service events were being counted from the intentionally capped event trace. No result shard was written. The check was corrected to use completed patients × five workflow steps. The discarded invocation is retained in the attempt log; 180 valid development results were then produced. Total simulator invocations were 181, below the overall 300-run ceiling.

## Development results

| Strategy | Relative mean wait | 95% CI | Relative P95 | Improved / degraded / tied | Gate |
|---|---:|---:|---:|---:|---|
| Round Robin | +0.59% | −0.23% to +1.39% | +15.00% | 14 / 19 / 3 | Fail mean and P95 |
| Residual Workload ETA | −0.59% | −0.85% to −0.39% | +0.59% | 25 / 8 / 3 | Fail 2% mean threshold |
| Projected Workload | −0.46% | −0.74% to −0.21% | +0.92% | 25 / 8 / 3 | Fail 2% mean threshold |
| Conditional RR/SYSTEM | −0.12% | −0.29% to 0.00% | +0.01% | 3 / 0 / 33 | Fail 2% mean threshold |

Residual and projected workload produced small, statistically stable pooled improvements, but their magnitude was far below the prospectively required practical threshold. The experiment did not redefine success after observing this result.

Round Robin’s substantial P95 degradation confirms that favorable behavior in one scenario class does not safely generalize across the factorial population.

## Cell and mechanism findings

Residual Workload ETA disagreed with SYSTEM on 19.0% of decisions, including 1,404 alternative-step choices. Its strongest cells were homogeneous Sequential balanced (−3.57% mean waiting) and homogeneous Partial balanced (−2.36%). It slightly degraded heterogeneous Partial balanced (+0.28%) and produced no difference in homogeneous Sequential uneven.

Projected Workload disagreed on 20.7% of decisions. Conditional Round Robin disagreed on only 3.1%, producing three improved scenarios and 33 ties. Round Robin disagreed on 37.9% and worsened pooled tail waiting materially.

These are descriptive development findings only. They were not used to modify a strategy or authorize a narrower post-hoc confirmation population.

## Confirmation decision

No heuristic met all development gates. Consequently:

- No selected-heuristic manifest was created.
- No confirmation run was executed.
- No threshold, formula, condition, or coefficient was changed.
- No reserved AI-4C.2 holdout or frozen benchmark seed was used.

## Engineering verification

Residual-estimator tests passed for the analytic conditional expectation, numerical integration, missing timestamps, queue sizes, multiple active services, capacities, duration scales, hidden-duration independence, and deterministic ties.

The complete backend regression suite, typecheck, ESLint, routing parity, replay parity, and research integrity checks passed. Production routing, SYSTEM semantics, Prisma, simulator transitions, queues, workflow behavior, arrivals, service durations, metrics, rewards, observation v2, PPO, and historical models remain unchanged.

## Recommendation

Do not proceed to AI-5C using these heuristics as verified teachers. Conduct a mechanism-focused analysis of the modest residual-workload effect or evaluate a different objective—most plausibly short-horizon cumulative physical queue area—in a separately predeclared phase.
