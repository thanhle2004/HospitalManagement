# Phase AI-3A — PPO Training Readiness Audit

Date: 2026-10-12

## Audit result

The environment is correct and reproducible for the frozen benchmark domain. TypeScript remains the only simulator. No training, model initialization, checkpoint, benchmark-result rewrite, production routing change, or database change was made.

The implementation matches the Phase AI-2 design. Two practical discrepancies from an ideal training system were identified, neither a correctness failure:

1. `Discrete(4096)` is intentionally much larger than the frozen catalog of 10 actions. The median valid-action count is 2, so masking is mandatory and the unmasked space is extremely sparse.
2. Process construction is fast, but the first reset includes `ts-node` startup and takes roughly 0.43–0.64 seconds. Reusing each environment process is important; creating one process per episode would be inefficient.

## Reward correctness

For 18 independent cases covering both profiles, all workflows, and three non-evaluation seeds, total transition reward was compared with a separate reconstruction from `QUEUED` and `SERVICE_STARTED` events:

```text
expected reward = -Σ(serviceStartedAt - queuedAt) / 1000
```

All cases matched exactly. This independently covers zero-time decisions, multiple rooms, terminal advancement, and dependency topologies. The controller's interval integral counts every queued patient once for each elapsed interval; service starts remove the patient before the next interval. No correction was required.

## Action and observation findings

- 1,800 audited decisions; valid actions: minimum 2, median 2, P95/P99 10, maximum 10.
- Every valid action had exactly one catalog index and every enabled mask index mapped to one valid action.
- Terminal masks are empty; invalid indices and masked actions raise errors.
- Catalog overflow above 4,096 fails explicitly.
- All observations had shape 1,249, finite values, valid zero padding/presence masks, deterministic ordering, and were contained by the Gymnasium space.
- Observed large-scale features include simulation time up to 17,206 seconds and workload up to 9,900 seconds. Time, queue/workload, expected-duration, and ordinal-ID features should be normalized by a future policy wrapper or feature extractor. Changing their meaning would require schema v2.

No future service durations, future arrivals, RNG state, or completion timestamps were found in observations.

## Replay and seed separation

Identical scenario seed, policy seed, and action generation produced byte-identical observations, masks, rewards, termination flags, metrics, and event traces. Changing only the policy seed changed the valid trajectory.

Training seeds are `31000001..31001000`, validation seeds are `32000001..32000100`, and frozen final evaluation remains `20261001..20261030`. These ranges are disjoint. The provisional configuration is `research_rl/training-config.v1.json`.

## Bridge performance

Measurements used 20 patients, three training-range seeds per profile/workflow, and persistent processes within each episode. Full measurements are in `research_rl/reports/bridge-performance.json`.

| Profile | Workflow | Cold reset median ms | Step P50/P95/P99 ms | Episode median ms | Decisions/s |
|---|---|---:|---:|---:|---:|
| Homogeneous | Independent | 432.1 | 0.42 / 0.79 / 0.98 | 49.9 | 1812 |
| Homogeneous | Sequential | 511.5 | 0.45 / 0.80 / 1.10 | 60.0 | 1732 |
| Homogeneous | Partial | 640.4 | 1.03 / 1.80 / 2.32 | 127.4 | 781 |
| Heterogeneous | Independent | 580.4 | 0.73 / 1.35 / 1.55 | 88.7 | 1090 |
| Heterogeneous | Sequential | 539.0 | 0.78 / 1.53 / 1.90 | 96.6 | 988 |
| Heterogeneous | Partial | 527.7 | 0.70 / 1.19 / 1.39 | 88.0 | 1126 |

Measured child RSS peaked around 9.2 MB after startup. This excludes the parent Python/PyTorch process and should not be interpreted as total training memory. One persistent subprocess per environment is viable for initial experiments; high parallelism should be profiled separately.

## Compatibility

Validated without constructing a model or calling training:

- Gymnasium 1.4.0
- NumPy 2.5.4
- PyTorch 2.14.1 CPU
- Stable-Baselines3 2.9.0
- sb3-contrib 2.9.0
- `Discrete(4096)` with native `action_masks()`
- Gymnasium environment checker

## Readiness gates

| Gate | Status |
|---|---|
| Simulator authority and production isolation | PASS |
| Reward correctness | PASS |
| Action-mask bijection and overflow behavior | PASS |
| Observation shape, finiteness, containment, leakage | PASS |
| Exact deterministic replay | PASS |
| Different policy-seed trajectory | PASS |
| Bridge lifecycle and error propagation | PASS |
| Bridge performance measured | PASS |
| Gymnasium compatibility | PASS |
| MaskablePPO interface/import compatibility | PASS |
| Frozen SYSTEM parity | PASS |
| PPO optimization behavior | NOT VERIFIED — reserved for AI-3B training |
| Multi-environment scaling | NOT VERIFIED — profile before large parallel runs |

## Verdict

**PASS for Phase AI-3B smoke training readiness**, subject to using action masking, disjoint training/validation seeds, persistent bridge processes, and no claims of hyperparameter optimality. The first training run should remain the configured 10,000-timestep smoke budget and must not use frozen evaluation seeds.
