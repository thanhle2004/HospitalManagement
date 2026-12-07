# Phase AI-6A — Hospital-Wide Lookahead Feasibility Study

## Verdict

**NO LOOKAHEAD IMPROVEMENT**

The deployable planners were valid, deterministic, leakage-resistant, and computationally bounded, but improved pooled development mean waiting by only 0.351%, well below the predeclared 2% practical threshold. Confirmation was therefore not authorized or executed.

## Architecture and information barrier

Lookahead-2 and Lookahead-3 search across routing decisions, with SYSTEM always retained among at most three actions per node. Planning uses a sanitized state containing arrived patients, current queues, active elapsed time, DAG definitions, compatibility, capacity, and expected durations. It excludes scenario seeds, unarrived patients, sampled durations, hidden completion times, future events, and evaluation randomness.

Hypothetical durations come from an independent fixed planning stream using the public Uniform(0.8E,1.2E) model. Future arrivals are not materialized inside the bounded batch. The internal objective sums predicted waiting workload, 0.1 times locked downstream work, and 0.05 times terminal unfinished workload. These scores do not alter authoritative metrics.

Hidden-future mutation tests confirmed action invariance. Candidate masks, stable ties, operation bounds, runtime recording, and exact SYSTEM fallback passed before development.

## Development results

Twenty-four new paired 100-patient scenarios covered all 12 workflow/profile/allocation cells. Seventy-two full runs completed with 500 service-wait observations per run and zero invalid actions.

| Planner | Mean wait | Scenario-cluster 95% CI | P95 | LOS | Improved / degraded scenarios |
|---|---:|---:|---:|---:|---:|
| Lookahead-2 | -0.351% | [-0.606%, -0.155%] | -0.198% | -0.313% | 17 / 5 |
| Lookahead-3 | -0.351% | [-0.609%, -0.146%] | -0.198% | -0.313% | 17 / 5 |

Both planners disagreed with SYSTEM on 19.24% of decisions and produced identical actions and outcomes. Their fallback rate was zero. Lookahead-2 planning runtime was 11.53 ms P50, 24.61 ms P95, and 96.86 ms maximum. Lookahead-3 was 11.70 ms P50, 24.83 ms P95, and 87.41 ms maximum. Runtime gates passed, but practical improvement did not.

## Oracle and mechanism findings

The separate retrospective diagnostic used actual future realizations at one sampled multi-action snapshot per development scenario and was excluded from planner selection. Depth-2 changed the first action in 16.7% of snapshots and changed pooled final mean waiting by +0.021%; depth-3 disagreed in 29.2% and changed mean waiting by +0.029%. It did not reveal a beneficial multi-decision opportunity under the frozen search objective.

The identical deployable depth-2/depth-3 results indicate that additional depth usually encountered no further independently routable patient before hidden completions or arrivals would be required. Respecting the information barrier therefore removed much of the apparent deeper-search opportunity. This is a substantive feasibility result rather than permission to expose future episode state.

## Selection and recommendation

Neither planner passed the 2% development gate. The independent 36-scenario confirmation manifest remains frozen and untouched. Retain SYSTEM and consolidate the thesis findings; AI-6B is not recommended and was not started.

Production routing, SYSTEM semantics, Prisma, simulator behavior, metrics, rewards, observation v2, PPO, and historical models were not changed. No neural model was trained or policy deployed.
