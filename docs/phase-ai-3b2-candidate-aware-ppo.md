# Phase AI-3B.2 — Candidate-Aware PPO Architecture and Controlled Prototype

Date: 2026-10-12

## Scope and integration audit

The authoritative TypeScript `ResearchEpisodeController`, action enumerator, action catalog, masks, reward accounting, and simulator lifecycle remain unchanged. The bridge now emits an additional research-only v2 observation alongside v1. Python retains `Discrete(4096)` and the native MaskablePPO mask contract.

An ordinary Stable-Baselines3 feature extractor was insufficient because MaskablePPO would still create an index-specific 4,096-output linear layer. `CandidateAwarePolicy` therefore replaces policy distribution construction while retaining MaskablePPO rollout collection, log probabilities, entropy, PPO ratios, clipping, value loss, optimization, serialization, and prediction APIs.

## Observation schema v2

Every catalog action has a candidate row at exactly the same index and a stable physical mapping in bridge `info.actionCatalog`. Missing capacity is zero padded; overflow remains a hard error rather than silent truncation. Raw patient, step, room, and strategy identifiers are excluded.

Eight global features describe normalized decision time, active-assignment state, READY/completed/locked/queued/in-service step fractions, and room count. Twelve candidate features describe normalized estimated waiting time, queue length, workload, expected duration, occupancy, capacity, display order, READY count, workflow progress, room availability, dependency progress, and current validity. Presence and validity masks are separate arrays.

All features are available at decision time. Materialized patient service durations and future events are excluded.

## Architecture

The actor applies the same candidate encoder and scorer to every present row:

`score_i = scorer(globalEncoder(global), candidateEncoder(candidate_i))`

There are no index-specific parameters, output biases, or positional embeddings. Scores are scattered back to their catalog indices and MaskablePPO applies the valid-action mask. Only present rows are evaluated, retaining the full 4,096-action contract without performing unnecessary padded-row computation.

The critic mean-pools shared encodings of valid candidates and combines that permutation-invariant result with the global encoding. Padded and invalid rows cannot affect the value.

## Property tests

- Physical probabilities permute with candidate rows to absolute tolerance `1e-7`.
- Critic values remain invariant to permutation to absolute tolerance `1e-7`.
- Observed maximum probability error across 100 live reversed-catalog checks was `1.19e-7`.
- Invalid actions receive zero probability and valid probabilities sum to one.
- Single-valid-action, multiple-action, full 4,096-candidate, finite-output, gradient, deterministic prediction, live Gymnasium, and save/reload cases pass.
- TypeScript alignment tests confirm candidate row, physical action, and mask alignment and reject mismatched lengths.

## Controlled training

The exact configuration is in `research_rl/candidate-training-config.v2.json`.

- CPU MaskablePPO, shared candidate actor and invariant critic
- A3 discounted-return normalization, training only
- Existing scenario cycle and seed range beginning at 31000001
- Requested 10,000 steps; 10,240 actual steps because PPO completes 512-step rollouts
- 20 completed episodes, 84.5 seconds wall clock, zero invalid actions
- Raw mean transition reward: -2,840.2; mean raw episode reward: -1,432,534.7

Final optimization diagnostics were value loss `0.0122`, explained variance `0.8755`, approximate KL `0.000272`, clip fraction `0`, entropy loss `-0.8709`, pre-clip gradient norm `0.1122`, and gradient clipping frequency `0%`. Initial-to-final parameter delta norms were actor `2.479`, critic `1.268`, and shared encoders `2.205`.

## Paired validation

Three held-out validation seeds (32000001–32000003) were used for each policy and condition. Values below are mean waiting seconds. This small sample supports a smoke-readiness conclusion, not statistical superiority.

| Condition | Candidate PPO | Fixed smoke-v1 | Fixed A3 | RandomValid | SYSTEM | Candidate − SYSTEM | Candidate − Random |
|---|---:|---:|---:|---:|---:|---:|---:|
| Homogeneous / Independent | 1384.4 | 3021.4 | 3005.2 | 1518.9 | 1383.1 | +1.2 | -134.5 |
| Homogeneous / Sequential | 1515.7 | 3016.1 | 3020.7 | 1824.3 | 1515.7 | 0.0 | -308.6 |
| Homogeneous / Partial | 1466.5 | 3033.8 | 3005.2 | 1751.6 | 1464.1 | +2.4 | -285.1 |
| Heterogeneous / Independent | 4125.1 | 8514.2 | 8878.6 | 4326.7 | 4122.5 | +2.6 | -201.6 |
| Heterogeneous / Sequential | 4337.5 | 8878.1 | 8878.1 | 4495.9 | 4337.5 | 0.0 | -158.4 |
| Heterogeneous / Partial | 4288.1 | 8866.7 | 8878.6 | 4468.7 | 4261.2 | +26.8 | -180.6 |

P95 waiting, LOS, throughput, utilization, completed patients, raw reward, invalid actions, and paired differences are retained in `validation-summary.csv`, `paired-differences.csv`, and `summary.json`. Every policy completed all patients; Candidate PPO had zero invalid actions.

## Behavior diagnostics

Across 100 live decisions, mean valid-action count was 6 and entropy was 1.617. Candidate PPO selected a minimum-estimated-wait candidate 74% of the time. Probability L1 sensitivity was `0.00134` for queue perturbation, `0.000995` for workload, `0.00117` for expected duration, and `0.425` when a valid room became unavailable. Mean valid-score standard deviation was `0.135`, demonstrating non-uniform candidate scores. Exact equivariance is structural and independently property-tested; high entropy alone is not treated as evidence of learning.

## Limitations and readiness verdict

The prototype was tested only on the existing six scenario families, three validation seeds, and short smoke budget. The generated scenario catalogs currently contain ten physical candidates, so generalization to materially different room/service catalogs remains unproven. Estimated-wait-related inputs provide a strong domain inductive bias, although they use decision-time state only and do not change SYSTEM or the reward objective.

**Verdict: conditionally ready for a separately approved Phase AI-3C.** Candidate-aware PPO fixed the demonstrated representation failure and achieved near-SYSTEM smoke performance while outperforming RandomValid in all six conditions. Phase AI-3C should first test multiple training seeds and varied catalog configurations; it must not proceed directly to frozen final evaluation on the strength of this small validation sample.

## Regression and isolation

The final verification covered backend typecheck, ESLint, research-routing tests, the complete backend suite, Python tests, Gymnasium checking, and the frozen SYSTEM parity test matrix. Production routing strategies, `RoutingEngineService`, Prisma, simulator timing/order/durations, workflow rules, metrics, benchmark algorithms, prior checkpoints, and frozen evaluation seeds were not modified or used.
