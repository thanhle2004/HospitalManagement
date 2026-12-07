# Phase AI-3C — Generalization and Multi-Seed Robustness

Date: 2026-10-13

## Experiment contract

The manifest was frozen before results in `research_rl/generalization-config.v1.json`.

- Initialization seeds: 410001, 410002, 410003, 410004, 410005.
- Training scenario seeds: 31010001–31011000, shared identically by all models.
- In-distribution validation seeds: 32010001–32010005.
- OOD validation seeds: 33010001–33010003.
- Frozen final seeds 20261001–20261030 were excluded from candidate training, validation, selection, and behavior analysis.
- Every model used the unchanged CandidateAwarePolicy, A3 return normalization, CPU, six-condition scenario cycle, and exactly 10,240 timesteps.

The predefined selection rule admits only complete, invalid-action-free checkpoints, minimizes mean ID waiting across the six conditions and five paired seeds, then tie-breaks by worst-condition waiting and initialization seed. It was applied without alteration after the matrix completed.

## Supported OOD suite

Fifteen research-only conditions cover all workflow topologies. Room variants use one room per service, three rooms per service, or allocation `[1,3,1,3,2]`. Duration-ratio variants apply multipliers `[0.5,1.5,0.75,1.25,2.0]`. Workload variants use 50 patients at 20-second arrivals and 150 patients at 5-second arrivals. Processing durations remain deterministic transformations of the TypeScript-generated values.

True room capacity above one was not tested. The standalone controller represents a room with one active service, so changing capacity would require new scheduling semantics. The limitation was reported rather than replaced with a Python simulator or fabricated behavior.

## Training results

| Initialization seed | Duration (s) | Steps | Episodes | Raw episode reward | Value loss | Explained variance | Gradient norm | Invalid actions |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 410001 | 216.4 | 10,240 | 20 | -1,457,938 | 0.01 | 0.89 | 0.11 | 0 |
| 410002 | 213.1 | 10,240 | 20 | -1,440,295 | 0.01 | 0.91 | 0.11 | 0 |
| 410003 | 183.7 | 10,240 | 20 | -1,452,461 | 0.01 | 0.91 | 0.11 | 0 |
| 410004 | 197.2 | 10,240 | 20 | -1,453,249 | 0.01 | 0.90 | 0.11 | 0 |
| 410005 | 220.3 | 10,240 | 20 | -1,412,078 | 0.01 | 0.87 | 0.12 | 0 |

Every checkpoint reloaded with identical deterministic prediction. Healthy value learning did not guarantee a consistent routing policy.

## In-distribution robustness

Mean waiting seconds aggregate scenario seeds within each model first, then summarize the five independent initialization replicates. Confidence intervals are t-based across five training replicates and therefore intentionally wide.

| Condition | Candidate mean | Training-seed SD | SYSTEM | RandomValid | PPO − SYSTEM | 95% CI |
|---|---:|---:|---:|---:|---:|---:|
| Homogeneous / Independent | 2052.7 | 609.7 | 1371.6 | 1511.6 | +681.2 | [-75.8, 1438.1] |
| Homogeneous / Sequential | 2200.2 | 647.0 | 1492.3 | 1762.9 | +707.9 | [-95.4, 1511.2] |
| Homogeneous / Partial | 2150.2 | 627.5 | 1443.0 | 1722.6 | +707.3 | [-71.8, 1486.3] |
| Heterogeneous / Independent | 6036.9 | 2219.5 | 4085.2 | 4246.0 | +1951.7 | [-803.7, 4707.1] |
| Heterogeneous / Sequential | 4754.2 | 411.5 | 4316.8 | 4489.7 | +437.4 | [-73.4, 948.3] |
| Heterogeneous / Partial | 4925.2 | 679.6 | 4232.4 | 4423.5 | +692.8 | [-150.9, 1536.5] |

Across conditions, the five-model ID mean was 3686.6 seconds with training-seed SD 813.2, versus SYSTEM 2823.5 and RandomValid 3026.0. Model-level ID means ranged from 2860.0 to 4611.0 seconds. This is material initialization sensitivity, not robust reproduction of the AI-3B.2 result.

## OOD robustness

| OOD condition | Candidate mean (s) | SYSTEM (s) | Difference (s) |
|---|---:|---:|---:|
| Fewer rooms / Independent | 8795.9 | 8600.9 | +195.0 |
| Fewer rooms / Sequential | 8873.9 | 8873.9 | 0.0 |
| Fewer rooms / Partial | 8844.9 | 8798.5 | +46.4 |
| More rooms / Independent | 4966.0 | 2618.2 | +2347.9 |
| More rooms / Sequential | 3078.3 | 2833.0 | +245.3 |
| More rooms / Partial | 3854.0 | 2727.4 | +1126.7 |
| Reallocated / Independent | 5580.8 | 3747.7 | +1833.1 |
| Reallocated / Sequential | 4047.4 | 4047.4 | 0.0 |
| Reallocated / Partial | 4544.8 | 3943.7 | +601.1 |
| Duration ratio / Independent | 7483.1 | 5212.2 | +2271.0 |
| Duration ratio / Sequential | 6568.6 | 5462.3 | +1106.3 |
| Duration ratio / Partial | 6789.1 | 5383.0 | +1406.1 |
| Low load / Independent | 2847.6 | 1880.0 | +967.6 |
| High load / Sequential | 7530.1 | 6610.7 | +919.4 |
| High load / Partial | 7600.2 | 6524.0 | +1076.2 |

The five-model OOD mean was 6093.6 seconds with training-seed SD 1074.2, versus SYSTEM 5150.9. Failures are strongest under added rooms, changed service ratios, and independent workflows. The untouched AI-3B.2 historical checkpoint remained near SYSTEM: 2831.0 versus 2823.5 seconds ID and 5159.6 versus 5150.9 OOD.

## Structural and behavior verification

Every new checkpoint passed actor permutation equivariance, critic permutation invariance, masking, finite-value, alignment, one-candidate, 5/10/15-candidate, and maximum 4,096-candidate checks. Maximum physical-probability error was `1.19e-7`, maximum critic error `2.38e-7`, invalid probability zero, and all trajectory invalid-action counts zero.

Identical-state analysis is restricted to the first routing decision of each paired scenario because the controller cannot clone arbitrary mid-episode snapshots. All five models selected a minimum-estimated-wait action in every probe. Physical agreement with SYSTEM ranged from 33% to 100% because several minimum-wait candidates tie and use different deterministic tie choices; the measured higher-wait frequency and disagreement wait gap were both zero. Queue, workload, duration, availability, score, and entropy diagnostics are stratified by checkpoint and ID/OOD in `behavior-summary.csv`.

## Selection

Seed 410001 was selected by the predefined ID-only rule. Its mean waiting was 2860.0 seconds ID versus SYSTEM 2823.5 and 5215.5 seconds OOD versus SYSTEM 5150.9. The selected artifact is saved under `generalization-v1/selected` with its preprocessing, manifest, and rationale. These validation-selected figures are not unbiased estimates of final performance.

## Readiness verdict

**FAIL for frozen final evaluation.** The architecture is structurally robust and at least two seeds reproduce useful performance, but the fixed training procedure is not initialization-robust: two seeds regress severely, one is intermediate, and the five-model mean underperforms RandomValid ID. OOD degradation is also substantial for several structural variants.

The next research iteration should diagnose optimization-policy bifurcation across seeds and define a seed-robust training or validation protocol. It must not use the frozen final set for that work. Phase AI-3C stops here; the final 30-seed candidate-policy benchmark was not executed.

## Regression and isolation

TypeScript typecheck, ESLint, research-routing tests, the complete backend suite, Python tests, Gymnasium checks, and the frozen SYSTEM-only parity matrix were run. Production routing, Prisma, benchmark algorithms, event timing/order, duration generation, workflow semantics, reward accounting, and metric definitions remain unchanged.
