# Phase AI-4B — Deterministic Counterfactual Routing Evaluation

## Verdict

**COUNTERFACTUAL OPPORTUNITY VERIFIED.** Exact replay parity passed for every sampled snapshot. With the same snapshot, the same materialized future arrivals and durations, and SYSTEM continuation in both branches, 31 of 63 alternative initial actions reduced final average physical queue waiting. Twelve improvements selected an action with a strictly greater immediate estimated wait than SYSTEM.

This is a valid causal comparison inside the current simulator: the initial physical action is the only changed input. It is not a deployable routing rule, a trained AI result, or evidence of generalization to unseen scenarios.

## A. State and randomness audit

`ResearchEpisodeController` contains the complete mutable research simulation state. The explicit inventory is in `research_rl/artifacts/counterfactual-v1/state-completeness-inventory.csv`.

- Immutable scenario state includes workflow definitions, dependencies, rooms, patients, arrivals, and actual patient-service durations.
- Mutable state includes per-patient step Maps, room queues, active services, timestamps, assignment sequence, current time, pending patient, termination, events, waits, LOS values, utilization accumulators, and transition waiting-area reward.
- Observations, masks, valid actions, and the action catalog are derived deterministically.
- Scenario randomness is fully materialized before the episode starts. No runtime RNG remains in the controller or stateless SYSTEM continuation policy.
- Maps, arrays, and nested active/queue objects are explicitly reconstructed; restored branches do not share mutable references.

There is no separate scheduled-event heap. The next event is derived from the first unarrived patient and minimum active-service `endsAtMs`; simultaneous completions and arrivals are processed in stable room/scenario order.

## B. Snapshot/restore codec

`ResearchEpisodeSnapshotV1` is a research-only, versioned codec on `ResearchEpisodeController`. It preserves the materialized scenario and every decision-relevant mutable field. Restore rejects incompatible versions, incomplete collections, duplicate or unknown identities, invalid references, non-finite clock/reward state, and a missing valid pending decision.

The codec deliberately supports the public routing-decision boundary rather than arbitrary instruction-level snapshots. It rebuilds the action catalog rather than storing a second derived copy. Details are recorded in `snapshot-restore-design.json`.

## C. Replay parity gate

Parity passed before counterfactual evaluation:

- 32 sampled decision snapshots across 12 scenarios.
- Independent, Sequential, and Partial workflows.
- Homogeneous and Heterogeneous processing profiles.
- Balanced and uneven room allocations.
- Early, later, queued, active-service, pending-DAG, and simultaneous-arrival states.
- Repeated restoration and independent controller instances.

Strict equality covered observations, candidate catalogs, masks, SYSTEM actions, action/reward trajectories, timestamps, patient and room transitions, final metrics, completion counts, event histories, and deterministic SHA-256 trajectory/event hashes. There were no floating-point tolerance exceptions. The machine-readable gate is `replay-parity-report.json`; dedicated tests also cover repeated restore, independent branch mutation, corrupted snapshots, and incompatible versions.

## D. Experimental design

The versioned configuration is `research_rl/counterfactual-config.v1.json`.

- 12 independent non-frozen seeds, one for each workflow × profile × allocation cell.
- 12 patients per scenario.
- Systematic decision ordinals 0, 8, and 20, provided that at least two valid physical actions exist.
- Maximum 36 snapshots; 32 qualified without outcome-based filtering.
- At most four deduplicated alternatives: second-lowest wait, different room, different step, and seeded random.
- 180-branch budget; 95 branches were executed: 32 replay baselines plus 63 alternatives.
- 5,000-decision termination limit.
- SYSTEM compatibility policy for every post-branch routing decision.

No frozen seed in 20261001–20261030 was used. No policy model was loaded, trained, or evaluated.

## E. Branch validity

For each snapshot, the evaluator restored a baseline, applied SYSTEM's action, and continued with SYSTEM. Each alternative restoration applied exactly one different enumerated valid physical action, then used the identical SYSTEM continuation. Every branch terminated with all 12 patients complete, zero invalid actions, and no deadlock, duplicate assignment, missing event, queue corruption, or invalid DAG transition.

The complete branch dataset includes snapshot/scenario identity, physical actions, estimated-wait difference, change type, branch metrics, paired deltas, snapshot hash, event-history hashes, trajectory hashes, parity status, and continuation policy.

## F. Results

| Result | Comparisons | Frequency |
|---|---:|---:|
| Alternative improved average wait | 31 | 49.2% |
| Alternative degraded average wait | 25 | 39.7% |
| Exact tie | 7 | 11.1% |

The best observed delta was **−44.083 seconds** average wait; the worst was **+31.383 seconds**. Among improved comparisons:

- 12 occurred outside immediate estimated-wait ties.
- The same 12 chose a strictly greater estimated-wait action.
- 14 improved mean wait while worsening P95 wait.
- None improved mean wait while worsening average LOS in this bounded sample.

By workflow:

| Workflow | Comparisons | Improved | Degraded | Tied | Mean delta |
|---|---:|---:|---:|---:|---:|
| Independent | 31 | 18 | 11 | 2 | −2.691 s |
| Sequential | 9 | 3 | 1 | 5 | −1.209 s |
| Partial | 23 | 10 | 13 | 0 | −0.112 s |

By processing profile, homogeneous comparisons averaged −3.642 seconds and heterogeneous comparisons averaged +0.375 seconds. Room-only alternatives improved 9/25 and averaged +1.731 seconds; step-and-room alternatives improved 22/38 and averaged −3.689 seconds. A pure step-only action is structurally impossible because each room is compatible with exactly one service; changing the step necessarily changes the room.

![Counterfactual outcome counts](../research_rl/artifacts/counterfactual-v1/counterfactual-outcomes.svg)

![Mean-wait delta distribution](../research_rl/artifacts/counterfactual-v1/mean-wait-delta-distribution.svg)

### Illustrative causal comparison

At snapshot CF-006 (seed 440202, Independent/Homogeneous/Uneven), SYSTEM selected `SERVICE_E/ROOM_E_1`. Selecting `SERVICE_A/ROOM_A_1` instead had a 600-second larger immediate estimated wait, yet reduced final average wait by 22.600 seconds and average LOS by 113 seconds. P95 wait increased by 320 seconds. Both branches then used SYSTEM and shared exactly the same materialized exogenous schedule. This demonstrates long-horizon opportunity and a metric trade-off; it does not supply a rule for recognizing such states prospectively.

## G. Statistical interpretation

The 63 alternatives are correlated within snapshots and scenarios. They are not treated as 63 independent experimental units. Scenario-level mean deltas across 12 independent seeds average −1.504 seconds, with standard deviation 8.508 seconds and a normal-approximation 95% interval of −6.318 to +3.310 seconds.

The interval crosses zero. Accordingly, this diagnostic verifies existence of some within-simulator counterfactual opportunities, not a population-average advantage or universal SYSTEM suboptimality. Best-per-snapshot results in `snapshot-oracle-bounds.csv` are retrospective oracle bounds only.

## H. Artifact inventory

Artifacts under `research_rl/artifacts/counterfactual-v1/`:

- `state-completeness-inventory.csv`
- `snapshot-restore-design.json`
- `replay-parity-report.json`
- `sampling-report.json`
- `branch-level-results.csv`
- `scenario-level-aggregates.csv`
- `opportunity-breakdown.csv`
- `opportunity-summary.json`
- `statistical-analysis.json`
- `snapshot-oracle-bounds.csv`
- `counterfactual-examples.json`
- `counterfactual-outcomes.svg`
- `mean-wait-delta-distribution.svg`
- `engineering-verification.json`

## I. Recommended next direction

If a later Phase AI-4C is authorized, use a separately predeclared non-frozen scenario set to test whether opportunity labels can be predicted prospectively from available versus augmented state. Do not train PPO first. The strongest next diagnostic is whether residual service time, queue composition, and explicit downstream DAG features predict the sign of the verified branch advantage without using future information.

## Isolation and scope confirmation

This phase changed only the research controller, research tests/evaluator, research artifacts, and this report. Production `RoutingEngineService`, `MinEstimatedWaitingTimeStrategy`, Prisma, benchmark algorithms, scenario distributions, timings, queues, DAG behavior, rewards, metrics, observation schema v2, and Candidate-Aware PPO remain unchanged. No training, Phase AI-4C work, frozen PPO evaluation, or frozen final benchmark run was performed.
