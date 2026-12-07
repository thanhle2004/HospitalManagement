# Phase AI-3B.1 — Reward, Gradient, and Action Representation Diagnostics

Date: 2026-10-12

## Scope

Four isolated 4,096-timestep ablations used training seed 31000101, identical model/optimizer/scenario cycling, and validation seeds 32000001–32000003. Original AI-3B artifacts were not overwritten. Simulator reward accounting and benchmark metrics were unchanged.

- A0: original training reward.
- A1: training reward × 0.001.
- A2: training reward × 0.0001.
- A3: online training-only discounted-return normalization; statistics frozen/not used during validation.

## Reward and return measurements

The original per-transition reward had mean -2,619.6, standard deviation 3,671.0, median -989, Q05 -10,212, and minimum -29,202. Episode returns averaged -1.34 million. Discounted returns expressed in waiting seconds had mean -238.9 and standard deviation 174.1. Reward magnitude followed queued-patient count multiplied by elapsed event time, including zero-time transitions; this confirms the expected queue integral rather than a reward-accounting defect.

## Optimizer diagnostics

| Ablation | Value loss | Explained variance | Approx KL | Clip fraction | Pre-clip gradient | Clip frequency | Policy parameter Δ |
|---|---:|---:|---:|---:|---:|---:|---:|
| A0 | 1.115e9 | ~0 | 8.5e-9 | 0.000 | 220,321 | 100% | 0.00036 |
| A1 | 1,107.2 | 0.00015 | 0.0144 | 0.0826 | 210.7 | 100% | 0.1737 |
| A2 | 5.000 | 0.4189 | 0.0114 | 0.0623 | 9.65 | 100% | 0.2275 |
| A3 | 0.0033 | 0.9631 | 0.0154 | 0.0611 | 0.477 | 40% | 0.3896 |

Optimizer steps did modify both policy and value parameters. Under A0, the value error standard deviation was 19,134.5 and every gradient update clipped; the policy parameter delta was nearly zero. Scaling and normalization progressively restored meaningful KL, policy updates, value fitting, and explained variance. Advantage normalization itself worked in every case (post-normalization mean approximately zero and standard deviation approximately one), but cannot repair the A0 value-target scale before value loss and gradient clipping.

## Action representation

The generated frozen scenarios all share the same ten physical action positions, so index semantics are stable within the frozen design and across seeds/topologies. They are not intrinsically stable across changed compatible-room configurations because catalog position, rather than an explicit candidate embedding, defines output meaning.

On 100 smoke-model observations:

- Mean masked entropy was 1.651, essentially the entropy of a uniform distribution over the currently valid actions.
- Increasing every observed queue/workload feature produced mean probability L1 change of only 6.6e-5.
- Under a reversed action-index permutation, the same physical action was retained only 38% of the time.
- Deterministic inference therefore turns extremely small output-logit differences into persistent index/tie choices.

The observation describes steps and rooms, but the MLP receives no explicit `action index → candidate step/room row` relationship. It must infer a fixed positional mapping separately for each output head. This is adequate only while catalog layout never changes and is a poor generalization mechanism.

## Validation

Mean waiting time in seconds, averaged across the six conditions:

| Ablation | PPO | PPO − SYSTEM |
|---|---:|---:|
| Original smoke-v1 | 5,888.4 | +3,041.0 |
| A0 | 5,952.5 | +3,105.2 |
| A1 | 5,944.8 | +3,097.4 |
| A2 | 5,947.1 | +3,099.7 |
| A3 | 5,944.4 | +3,097.0 |

All policies completed all patients with zero invalid actions. Although A2/A3 repaired optimizer and value-learning behavior within 4,096 steps, none produced a useful validation improvement. Across the six conditions, A3 PPO mean waits were 3005.2, 3020.7, 3005.2, 8878.6, 8878.1, and 8878.6 seconds. Detailed P95, LOS, throughput, utilization, original unscaled reward, and paired RandomValid/SYSTEM differences are in `research_rl/artifacts/diagnostics-v1/summary.json`.

## Hypothesis classification

| Hypothesis | Classification | Evidence |
|---|---|---|
| Original reward/value scale prevents useful optimization | SUPPORTED | A0 clipped 100%, value loss 1.1e9 and near-zero KL; A2/A3 restored KL and value fitting. |
| Optimizer performs no parameter updates | NOT SUPPORTED | Measured non-zero policy/value deltas in all ablations. |
| Advantage normalization is broken | NOT SUPPORTED | Normalized advantages consistently had mean ~0 and SD ~1. |
| Reward accounting/objective is incorrectly implemented | NOT SUPPORTED | Queue/time relationship and prior event reconstruction match exactly. |
| Fixed action heads exhibit index/tie bias and weak state sensitivity | SUPPORTED | Near-uniform entropy, 6.6e-5 workload sensitivity, 38% permutation consistency. |
| Reward normalization alone yields a useful policy at 4,096 steps | NOT SUPPORTED | A3 optimization metrics improved, but validation did not. |
| Sparse 4096 action space alone causes failure | INCONCLUSIVE | Masking is correct; no controlled compact-action experiment was run. |
| Longer training with A3 will solve performance | INCONCLUSIVE | Limited diagnostics intentionally did not run large-scale training. |

## Recommendation

Do not proceed to final AI-vs-SYSTEM evaluation. A next research phase should prototype a candidate-aware policy that scores each valid `(step, room)` candidate from shared candidate features, making physical semantics explicit and permutation-equivariant. A3-style frozen training normalization is the strongest reward treatment tested, but it should be combined with that representation and validated on training/validation seeds before any larger run.

Machine-readable reports and plots are under `research_rl/artifacts/diagnostics-v1`.

## Reproducibility and artifacts

The exact matrix is recorded in `research_rl/diagnostics-config.v1.json`. Each ablation used 4,096 actual environment steps on CPU and took 28–32 seconds. A0–A3 have isolated model, preprocessing, and report directories; the original `smoke-v1` artifacts remain untouched. Validation used the same three held-out seeds for PPO, RandomValid, and SYSTEM in every scenario.

- `ablation-summary.csv`, `validation-summary.csv`, and `action-preference.csv` provide compact machine-readable tables.
- `combined.json` retains full transition/context and optimizer diagnostics; `summary.json` contains the aggregate analysis.
- `reward-return-distribution.svg`, `value-prediction-target.svg`, `gradient-norm.svg`, `kl-clip.svg`, `entropy-valid-actions.svg`, `action-index-preference.svg`, and `waiting-comparison.svg` are the requested diagnostic plots.

## Verification

- Python environment tests: 4 passed; all research scripts compile.
- Backend typecheck and lint: passed.
- Backend regression suite: 52 suites and 424 tests passed, including research-routing parity and research-episode tests.
- Invalid-action count: zero in every training and validation run; every validation episode completed.
- No production routing strategy, routing engine, Prisma schema, simulator timing, event ordering, processing-time generation, workflow rule, metric definition, or frozen benchmark input was changed in Phase AI-3B.1.
