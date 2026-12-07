# PA-5 exploratory results

1440 runs, 720 pairs, 72 cells, 10 paired seeds per cell. Discovery evidence only; holdout remains ungenerated until the plan lock.

| Interval | Mean LOS A/B/? | P95 LOS A/B/? | Mean physical wait A/B/? | P95 physical wait A/B/? | READY-to-service A/B/? |
|---|---|---|---|---|---|
| 150s | 16/0/2 | 13/0/5 | 16/0/2 | 13/0/5 | 16/0/2 |
| 240s | 15/0/3 | 15/0/3 | 15/0/3 | 12/0/6 | 16/0/2 |
| 450s | 14/0/4 | 8/0/10 | 14/0/4 | 8/0/10 | 14/0/4 |
| 600s | 9/0/9 | 6/0/12 | 9/0/9 | 9/0/9 | 9/0/9 |

Each primary metric has its own 72-cell Holm family. ? means inconclusive, not equivalent. Positive B−A duration differences favor A.

| Cell | Δ mean LOS seconds [ordinary 95% CI] | Relative Δ/A | Holm q | Conclusion |
|---|---|---:|---:|---|
| 150s / INDEPENDENT / HOMOGENEOUS / S1 | +361.59 [+316.02, +407.16] | +14.87% | 1.176e-06 | A |
| 150s / INDEPENDENT / HOMOGENEOUS / S2 | +1282.79 [+1228.69, +1336.88] | +39.71% | 9.706e-11 | A |
| 150s / INDEPENDENT / HOMOGENEOUS / S3 | +2372.39 [+2266.29, +2478.48] | +43.88% | 1.621e-10 | A |
| 150s / INDEPENDENT / HETEROGENEOUS / S1 | +151.39 [+79.54, +223.24] | +0.90% | 0.02245 | A |
| 150s / INDEPENDENT / HETEROGENEOUS / S2 | +930.60 [+729.49, +1131.72] | +5.41% | 8.795e-05 | A |
| 150s / INDEPENDENT / HETEROGENEOUS / S3 | +2175.36 [+1950.77, +2399.95] | +11.82% | 2.433e-07 | A |
| 150s / SEQUENTIAL / HOMOGENEOUS / S1 | +278.29 [+228.51, +328.06] | +11.46% | 2.016e-05 | A |
| 150s / SEQUENTIAL / HOMOGENEOUS / S2 | +461.49 [+423.66, +499.32] | +14.09% | 3.295e-08 | A |
| 150s / SEQUENTIAL / HOMOGENEOUS / S3 | +1092.40 [+1037.48, +1147.32] | +19.15% | 4.564e-10 | A |
| 150s / SEQUENTIAL / HETEROGENEOUS / S1 | +73.86 [-16.60, +164.31] | +0.42% | 0.8802 | inconclusive |
| 150s / SEQUENTIAL / HETEROGENEOUS / S2 | +236.61 [+142.02, +331.21] | +1.30% | 0.007313 | A |
| 150s / SEQUENTIAL / HETEROGENEOUS / S3 | +393.84 [+282.43, +505.26] | +1.94% | 0.0007108 | A |
| 150s / PARTIAL / HOMOGENEOUS / S1 | +253.62 [+194.12, +313.13] | +9.88% | 0.0001599 | A |
| 150s / PARTIAL / HOMOGENEOUS / S2 | +745.82 [+654.98, +836.67] | +21.64% | 9.068e-07 | A |
| 150s / PARTIAL / HOMOGENEOUS / S3 | +1635.86 [+1527.70, +1744.02] | +28.83% | 5.068e-09 | A |
| 150s / PARTIAL / HETEROGENEOUS / S1 | +89.31 [-1.69, +180.31] | +0.52% | 0.5356 | inconclusive |
| 150s / PARTIAL / HETEROGENEOUS / S2 | +693.88 [+553.83, +833.94] | +3.91% | 5.362e-05 | A |
| 150s / PARTIAL / HETEROGENEOUS / S3 | +1400.00 [+1104.31, +1695.68] | +7.22% | 7.455e-05 | A |
| 240s / INDEPENDENT / HOMOGENEOUS / S1 | +86.45 [+68.57, +104.32] | +4.94% | 6.413e-05 | A |
| 240s / INDEPENDENT / HOMOGENEOUS / S2 | +594.59 [+557.07, +632.11] | +21.92% | 3.391e-09 | A |
| 240s / INDEPENDENT / HOMOGENEOUS / S3 | +1086.38 [+1013.68, +1159.09] | +22.68% | 5.562e-09 | A |
| 240s / INDEPENDENT / HETEROGENEOUS / S1 | +87.22 [+24.20, +150.24] | +0.70% | 0.1694 | inconclusive |
| 240s / INDEPENDENT / HETEROGENEOUS / S2 | +673.07 [+565.44, +780.70] | +5.16% | 8.058e-06 | A |
| 240s / INDEPENDENT / HETEROGENEOUS / S3 | +1656.22 [+1463.76, +1848.68] | +11.52% | 6.221e-07 | A |
| 240s / SEQUENTIAL / HOMOGENEOUS / S1 | +7.74 [+3.69, +11.78] | +0.45% | 0.04039 | A |
| 240s / SEQUENTIAL / HOMOGENEOUS / S2 | +159.67 [+142.81, +176.54] | +5.98% | 2.878e-07 | A |
| 240s / SEQUENTIAL / HOMOGENEOUS / S3 | +390.07 [+362.93, +417.20] | +8.11% | 7.741e-09 | A |
| 240s / SEQUENTIAL / HETEROGENEOUS / S1 | +89.34 [+16.80, +161.88] | +0.69% | 0.233 | inconclusive |
| 240s / SEQUENTIAL / HETEROGENEOUS / S2 | +258.51 [+184.26, +332.76] | +1.87% | 0.0007774 | A |
| 240s / SEQUENTIAL / HETEROGENEOUS / S3 | +459.52 [+298.40, +620.64] | +2.89% | 0.003302 | A |
| 240s / PARTIAL / HOMOGENEOUS / S1 | +64.38 [+40.42, +88.34] | +3.68% | 0.004785 | A |
| 240s / PARTIAL / HOMOGENEOUS / S2 | +386.15 [+373.44, +398.87] | +14.12% | 1.067e-11 | A |
| 240s / PARTIAL / HOMOGENEOUS / S3 | +802.34 [+732.56, +872.12] | +16.56% | 5.489e-08 | A |
| 240s / PARTIAL / HETEROGENEOUS / S1 | +83.22 [-19.60, +186.03] | +0.65% | 0.8802 | inconclusive |
| 240s / PARTIAL / HETEROGENEOUS / S2 | +670.92 [+537.57, +804.28] | +4.96% | 4.829e-05 | A |
| 240s / PARTIAL / HETEROGENEOUS / S3 | +1306.68 [+1163.65, +1449.71] | +8.62% | 3.807e-07 | A |
| 450s / INDEPENDENT / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 450s / INDEPENDENT / HOMOGENEOUS / S2 | +19.88 [+13.44, +26.32] | +0.78% | 0.001864 | A |
| 450s / INDEPENDENT / HOMOGENEOUS / S3 | +202.28 [+191.11, +213.45] | +4.42% | 1.041e-09 | A |
| 450s / INDEPENDENT / HETEROGENEOUS / S1 | +1.56 [-12.64, +15.77] | +0.05% | 1 | inconclusive |
| 450s / INDEPENDENT / HETEROGENEOUS / S2 | +447.30 [+384.25, +510.35] | +10.82% | 2.88e-06 | A |
| 450s / INDEPENDENT / HETEROGENEOUS / S3 | +1023.54 [+900.79, +1146.29] | +16.14% | 8.059e-07 | A |
| 450s / SEQUENTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 450s / SEQUENTIAL / HOMOGENEOUS / S2 | +17.24 [+13.36, +21.11] | +0.68% | 0.0001161 | A |
| 450s / SEQUENTIAL / HOMOGENEOUS / S3 | +110.02 [+94.18, +125.87] | +2.40% | 3.329e-06 | A |
| 450s / SEQUENTIAL / HETEROGENEOUS / S1 | +11.97 [+7.22, +16.71] | +0.36% | 0.007313 | A |
| 450s / SEQUENTIAL / HETEROGENEOUS / S2 | +138.75 [+89.16, +188.33] | +3.38% | 0.003674 | A |
| 450s / SEQUENTIAL / HETEROGENEOUS / S3 | +526.89 [+436.13, +617.66] | +8.30% | 1.495e-05 | A |
| 450s / PARTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 450s / PARTIAL / HOMOGENEOUS / S2 | +18.47 [+13.07, +23.87] | +0.72% | 0.0008657 | A |
| 450s / PARTIAL / HOMOGENEOUS / S3 | +177.09 [+158.86, +195.32] | +3.86% | 2.415e-07 | A |
| 450s / PARTIAL / HETEROGENEOUS / S1 | +11.97 [+7.22, +16.71] | +0.36% | 0.007313 | A |
| 450s / PARTIAL / HETEROGENEOUS / S2 | +471.11 [+366.78, +575.44] | +11.32% | 0.0001049 | A |
| 450s / PARTIAL / HETEROGENEOUS / S3 | +865.74 [+745.63, +985.84] | +13.58% | 2.563e-06 | A |
| 600s / INDEPENDENT / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 600s / INDEPENDENT / HOMOGENEOUS / S2 | +2.12 [+0.81, +3.43] | +0.08% | 0.08876 | inconclusive |
| 600s / INDEPENDENT / HOMOGENEOUS / S3 | +99.49 [+86.57, +112.41] | +2.20% | 1.466e-06 | A |
| 600s / INDEPENDENT / HETEROGENEOUS / S1 | +5.99 [+2.50, +9.47] | +0.22% | 0.06635 | inconclusive |
| 600s / INDEPENDENT / HETEROGENEOUS / S2 | +153.98 [+137.81, +170.14] | +4.31% | 2.772e-07 | A |
| 600s / INDEPENDENT / HETEROGENEOUS / S3 | +585.76 [+511.22, +660.29] | +10.28% | 1.254e-06 | A |
| 600s / SEQUENTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 600s / SEQUENTIAL / HOMOGENEOUS / S2 | +2.12 [+0.81, +3.43] | +0.08% | 0.08876 | inconclusive |
| 600s / SEQUENTIAL / HOMOGENEOUS / S3 | +79.39 [+70.78, +87.99] | +1.75% | 3.55e-07 | A |
| 600s / SEQUENTIAL / HETEROGENEOUS / S1 | +1.12 [+0.26, +1.98] | +0.04% | 0.2073 | inconclusive |
| 600s / SEQUENTIAL / HETEROGENEOUS / S2 | +19.58 [+9.02, +30.13] | +0.54% | 0.04649 | A |
| 600s / SEQUENTIAL / HETEROGENEOUS / S3 | +242.30 [+212.13, +272.47] | +4.27% | 1.079e-06 | A |
| 600s / PARTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 600s / PARTIAL / HOMOGENEOUS / S2 | +2.12 [+0.81, +3.43] | +0.08% | 0.08876 | inconclusive |
| 600s / PARTIAL / HOMOGENEOUS / S3 | +86.05 [+73.81, +98.28] | +1.90% | 3.042e-06 | A |
| 600s / PARTIAL / HETEROGENEOUS / S1 | +1.12 [+0.26, +1.98] | +0.04% | 0.2073 | inconclusive |
| 600s / PARTIAL / HETEROGENEOUS / S2 | +19.58 [+9.02, +30.13] | +0.54% | 0.04649 | A |
| 600s / PARTIAL / HETEROGENEOUS / S3 | +441.04 [+392.12, +489.95] | +7.75% | 4.199e-07 | A |

## Capacity observations

| Profile / interval / policy | Mean global queue | Time-weighted queue P95 (mean over runs) | Mean utilization % | Mean D utilization % | Mean drain minutes |
|---|---:|---:|---:|---:|---:|
| HOMOGENEOUS / 150s / A | 4.566 | 8.81 | 80.02 | 80.28 | 66.33 |
| HOMOGENEOUS / 150s / B | 8.805 | 15.54 | 76.00 | 76.24 | 84.81 |
| HOMOGENEOUS / 240s / A | 0.579 | 1.91 | 56.03 | 56.21 | 50.90 |
| HOMOGENEOUS / 240s / B | 1.974 | 4.19 | 55.34 | 55.52 | 56.92 |
| HOMOGENEOUS / 450s / A | 0.052 | 0.33 | 31.60 | 31.70 | 48.72 |
| HOMOGENEOUS / 450s / B | 0.175 | 0.70 | 31.57 | 31.67 | 49.49 |
| HOMOGENEOUS / 600s / A | 0.012 | 0.01 | 24.07 | 24.15 | 48.31 |
| HOMOGENEOUS / 600s / B | 0.059 | 0.33 | 24.07 | 24.14 | 48.57 |
| HETEROGENEOUS / 150s / A | 29.603 | 58.33 | 51.36 | 94.23 | 550.92 |
| HETEROGENEOUS / 150s / B | 30.634 | 59.60 | 50.72 | 93.07 | 561.17 |
| HETEROGENEOUS / 240s / A | 20.573 | 41.43 | 51.04 | 93.65 | 407.37 |
| HETEROGENEOUS / 240s / B | 21.500 | 42.43 | 50.39 | 92.46 | 418.01 |
| HETEROGENEOUS / 450s / A | 1.408 | 2.96 | 49.73 | 91.25 | 82.19 |
| HETEROGENEOUS / 450s / B | 2.148 | 4.04 | 49.26 | 90.39 | 90.42 |
| HETEROGENEOUS / 600s / A | 0.159 | 0.72 | 38.83 | 71.24 | 65.81 |
| HETEROGENEOUS / 600s / B | 0.408 | 1.20 | 38.66 | 70.94 | 70.49 |

These capacity rows are descriptive equal-weight averages across workflows/delays/seeds. Service-specific offered load is a demand/capacity ratio; it is not observed utilization. Finite runs can have queues below nominal capacity.

## Mechanism and practical screens

At 150s, 6/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 180/180 pairs. This is not an equivalence test or causal mediation estimate.

At 240s, 6/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 180/180 pairs. This is not an equivalence test or causal mediation estimate.

At 450s, 13/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 145/180 pairs. This is not an equivalence test or causal mediation estimate.

At 600s, 16/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 133/180 pairs. This is not an equivalence test or causal mediation estimate.

All recorded visits and services complete; independent event and paired-statistical checks must pass before this stage is accepted. No exploratory scenario is removed or tuned for holdout. No new routing algorithm or production change is proposed.
