# PA-5 confirmatory results

4320 runs, 2160 pairs, 72 cells, 30 paired seeds per cell. Confirmatory inference uses only the reserved holdout cohort. Ordinary paired 95% intervals are not simultaneous.

| Interval | Mean LOS A/B/? | P95 LOS A/B/? | Mean physical wait A/B/? | P95 physical wait A/B/? | READY-to-service A/B/? |
|---|---|---|---|---|---|
| 150s | 18/0/0 | 16/0/2 | 18/0/0 | 13/0/5 | 18/0/0 |
| 240s | 18/0/0 | 15/0/3 | 18/0/0 | 12/0/6 | 18/0/0 |
| 450s | 14/0/4 | 11/0/7 | 14/0/4 | 9/0/9 | 15/0/3 |
| 600s | 15/0/3 | 10/0/8 | 15/0/3 | 9/0/9 | 15/0/3 |

Each primary metric has its own 72-cell Holm family. ? means inconclusive, not equivalent. Positive B−A duration differences favor A.

| Cell | Δ mean LOS seconds [ordinary 95% CI] | Relative Δ/A | Holm q | Conclusion |
|---|---|---:|---:|---|
| 150s / INDEPENDENT / HOMOGENEOUS / S1 | +345.73 [+324.74, +366.73] | +14.10% | 4.853e-23 | A |
| 150s / INDEPENDENT / HOMOGENEOUS / S2 | +1343.21 [+1303.62, +1382.80] | +41.86% | 6.158e-32 | A |
| 150s / INDEPENDENT / HOMOGENEOUS / S3 | +2336.08 [+2262.40, +2409.76] | +43.32% | 4.272e-31 | A |
| 150s / INDEPENDENT / HETEROGENEOUS / S1 | +205.21 [+139.54, +270.87] | +1.22% | 9.309e-06 | A |
| 150s / INDEPENDENT / HETEROGENEOUS / S2 | +834.11 [+753.09, +915.12] | +4.83% | 1.659e-17 | A |
| 150s / INDEPENDENT / HETEROGENEOUS / S3 | +2284.96 [+2132.49, +2437.42] | +12.38% | 6.604e-22 | A |
| 150s / SEQUENTIAL / HOMOGENEOUS / S1 | +215.63 [+190.79, +240.46] | +8.87% | 1.401e-15 | A |
| 150s / SEQUENTIAL / HOMOGENEOUS / S2 | +430.92 [+404.26, +457.59] | +13.08% | 7.984e-23 | A |
| 150s / SEQUENTIAL / HOMOGENEOUS / S3 | +1089.50 [+1042.98, +1136.03] | +19.11% | 2.435e-27 | A |
| 150s / SEQUENTIAL / HETEROGENEOUS / S1 | +61.06 [+30.13, +92.00] | +0.35% | 0.00362 | A |
| 150s / SEQUENTIAL / HETEROGENEOUS / S2 | +176.67 [+134.53, +218.81] | +0.97% | 4.211e-08 | A |
| 150s / SEQUENTIAL / HETEROGENEOUS / S3 | +459.98 [+399.58, +520.38] | +2.27% | 4.054e-14 | A |
| 150s / PARTIAL / HOMOGENEOUS / S1 | +227.20 [+208.50, +245.90] | +8.79% | 1.998e-19 | A |
| 150s / PARTIAL / HOMOGENEOUS / S2 | +744.79 [+712.50, +777.08] | +21.69% | 3.702e-27 | A |
| 150s / PARTIAL / HOMOGENEOUS / S3 | +1639.83 [+1567.04, +1712.63] | +28.93% | 7.171e-27 | A |
| 150s / PARTIAL / HETEROGENEOUS / S1 | +173.35 [+118.42, +228.27] | +1.01% | 8.302e-06 | A |
| 150s / PARTIAL / HETEROGENEOUS / S2 | +731.68 [+648.32, +815.05] | +4.14% | 1.082e-15 | A |
| 150s / PARTIAL / HETEROGENEOUS / S3 | +1486.79 [+1359.00, +1614.59] | +7.65% | 6.349e-19 | A |
| 240s / INDEPENDENT / HOMOGENEOUS / S1 | +94.70 [+81.43, +107.98] | +5.40% | 2.053e-13 | A |
| 240s / INDEPENDENT / HOMOGENEOUS / S2 | +584.09 [+569.18, +598.99] | +21.52% | 9.733e-34 | A |
| 240s / INDEPENDENT / HOMOGENEOUS / S3 | +1112.50 [+1068.29, +1156.71] | +23.34% | 3.189e-28 | A |
| 240s / INDEPENDENT / HETEROGENEOUS / S1 | +123.13 [+77.59, +168.67] | +0.98% | 8.584e-05 | A |
| 240s / INDEPENDENT / HETEROGENEOUS / S2 | +633.90 [+557.01, +710.79] | +4.86% | 5.393e-15 | A |
| 240s / INDEPENDENT / HETEROGENEOUS / S3 | +1495.53 [+1350.97, +1640.10] | +10.38% | 1.492e-17 | A |
| 240s / SEQUENTIAL / HOMOGENEOUS / S1 | +11.30 [+8.53, +14.06] | +0.65% | 6.859e-08 | A |
| 240s / SEQUENTIAL / HOMOGENEOUS / S2 | +156.65 [+148.43, +164.87] | +5.88% | 8.101e-25 | A |
| 240s / SEQUENTIAL / HOMOGENEOUS / S3 | +401.51 [+379.09, +423.93] | +8.40% | 4.678e-24 | A |
| 240s / SEQUENTIAL / HETEROGENEOUS / S1 | +34.99 [+13.55, +56.43] | +0.27% | 0.01864 | A |
| 240s / SEQUENTIAL / HETEROGENEOUS / S2 | +186.84 [+156.38, +217.30] | +1.35% | 7.919e-12 | A |
| 240s / SEQUENTIAL / HETEROGENEOUS / S3 | +466.71 [+395.36, +538.06] | +2.94% | 1.668e-12 | A |
| 240s / PARTIAL / HOMOGENEOUS / S1 | +59.29 [+49.62, +68.95] | +3.40% | 7.919e-12 | A |
| 240s / PARTIAL / HOMOGENEOUS / S2 | +392.34 [+376.77, +407.91] | +14.38% | 3.114e-28 | A |
| 240s / PARTIAL / HOMOGENEOUS / S3 | +789.34 [+756.91, +821.76] | +16.43% | 8.155e-28 | A |
| 240s / PARTIAL / HETEROGENEOUS / S1 | +88.12 [+40.70, +135.54] | +0.68% | 0.00617 | A |
| 240s / PARTIAL / HETEROGENEOUS / S2 | +640.73 [+551.32, +730.13] | +4.73% | 1.889e-13 | A |
| 240s / PARTIAL / HETEROGENEOUS / S3 | +1239.80 [+1136.80, +1342.81] | +8.15% | 2.534e-19 | A |
| 450s / INDEPENDENT / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 450s / INDEPENDENT / HOMOGENEOUS / S2 | +16.23 [+14.16, +18.30] | +0.64% | 2.004e-14 | A |
| 450s / INDEPENDENT / HOMOGENEOUS / S3 | +202.51 [+187.41, +217.62] | +4.44% | 1.304e-20 | A |
| 450s / INDEPENDENT / HETEROGENEOUS / S1 | +5.49 [-2.24, +13.21] | +0.17% | 1 | inconclusive |
| 450s / INDEPENDENT / HETEROGENEOUS / S2 | +482.34 [+439.97, +524.71] | +11.74% | 1.132e-18 | A |
| 450s / INDEPENDENT / HETEROGENEOUS / S3 | +1080.16 [+1002.92, +1157.41] | +17.23% | 4.209e-21 | A |
| 450s / SEQUENTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 450s / SEQUENTIAL / HOMOGENEOUS / S2 | +15.60 [+13.90, +17.30] | +0.61% | 3.337e-16 | A |
| 450s / SEQUENTIAL / HOMOGENEOUS / S3 | +118.99 [+111.71, +126.27] | +2.61% | 5.83e-23 | A |
| 450s / SEQUENTIAL / HETEROGENEOUS / S1 | +11.92 [+10.10, +13.74] | +0.36% | 1.652e-12 | A |
| 450s / SEQUENTIAL / HETEROGENEOUS / S2 | +146.33 [+109.65, +183.01] | +3.58% | 1.071e-07 | A |
| 450s / SEQUENTIAL / HETEROGENEOUS / S3 | +453.01 [+407.65, +498.37] | +7.18% | 3.61e-17 | A |
| 450s / PARTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 450s / PARTIAL / HOMOGENEOUS / S2 | +15.52 [+13.83, +17.22] | +0.61% | 3.533e-16 | A |
| 450s / PARTIAL / HOMOGENEOUS / S3 | +162.64 [+146.80, +178.49] | +3.55% | 1.763e-17 | A |
| 450s / PARTIAL / HETEROGENEOUS / S1 | +11.92 [+10.10, +13.74] | +0.36% | 1.652e-12 | A |
| 450s / PARTIAL / HETEROGENEOUS / S2 | +563.83 [+513.88, +613.79] | +13.65% | 1.401e-18 | A |
| 450s / PARTIAL / HETEROGENEOUS / S3 | +858.00 [+807.91, +908.10] | +13.51% | 1.629e-23 | A |
| 600s / INDEPENDENT / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 600s / INDEPENDENT / HOMOGENEOUS / S2 | +2.03 [+1.28, +2.77] | +0.08% | 8.584e-05 | A |
| 600s / INDEPENDENT / HOMOGENEOUS / S3 | +104.66 [+97.42, +111.90] | +2.32% | 1.769e-21 | A |
| 600s / INDEPENDENT / HETEROGENEOUS / S1 | +5.99 [+4.28, +7.69] | +0.22% | 1.251e-06 | A |
| 600s / INDEPENDENT / HETEROGENEOUS / S2 | +143.62 [+134.02, +153.23] | +4.02% | 6.924e-22 | A |
| 600s / INDEPENDENT / HETEROGENEOUS / S3 | +596.53 [+566.65, +626.40] | +10.50% | 2.222e-25 | A |
| 600s / SEQUENTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 600s / SEQUENTIAL / HOMOGENEOUS / S2 | +2.03 [+1.28, +2.77] | +0.08% | 8.584e-05 | A |
| 600s / SEQUENTIAL / HOMOGENEOUS / S3 | +81.62 [+77.44, +85.80] | +1.81% | 4.225e-25 | A |
| 600s / SEQUENTIAL / HETEROGENEOUS / S1 | +0.92 [+0.46, +1.37] | +0.03% | 0.003274 | A |
| 600s / SEQUENTIAL / HETEROGENEOUS / S2 | +19.49 [+14.86, +24.12] | +0.54% | 4.185e-08 | A |
| 600s / SEQUENTIAL / HETEROGENEOUS / S3 | +261.30 [+243.16, +279.44] | +4.63% | 1.906e-21 | A |
| 600s / PARTIAL / HOMOGENEOUS / S1 | +0.00 [+0.00, +0.00] | +0.00% | 1 | inconclusive |
| 600s / PARTIAL / HOMOGENEOUS / S2 | +2.03 [+1.28, +2.77] | +0.08% | 8.584e-05 | A |
| 600s / PARTIAL / HOMOGENEOUS / S3 | +90.65 [+84.03, +97.27] | +2.01% | 7.394e-21 | A |
| 600s / PARTIAL / HETEROGENEOUS / S1 | +0.92 [+0.46, +1.37] | +0.03% | 0.003274 | A |
| 600s / PARTIAL / HETEROGENEOUS / S2 | +19.49 [+14.86, +24.12] | +0.54% | 4.185e-08 | A |
| 600s / PARTIAL / HETEROGENEOUS / S3 | +418.98 [+389.45, +448.52] | +7.38% | 2.87e-21 | A |

## Capacity observations

| Profile / interval / policy | Mean global queue | Time-weighted queue P95 (mean over runs) | Mean utilization % | Mean D utilization % | Mean drain minutes |
|---|---:|---:|---:|---:|---:|
| HOMOGENEOUS / 150s / A | 4.609 | 8.83 | 80.04 | 80.12 | 66.44 |
| HOMOGENEOUS / 150s / B | 8.780 | 15.61 | 76.10 | 76.17 | 84.66 |
| HOMOGENEOUS / 240s / A | 0.562 | 1.88 | 56.06 | 56.12 | 50.88 |
| HOMOGENEOUS / 240s / B | 1.961 | 4.15 | 55.31 | 55.37 | 57.49 |
| HOMOGENEOUS / 450s / A | 0.053 | 0.33 | 31.61 | 31.64 | 48.84 |
| HOMOGENEOUS / 450s / B | 0.173 | 0.64 | 31.57 | 31.61 | 49.74 |
| HOMOGENEOUS / 600s / A | 0.013 | 0.05 | 24.08 | 24.10 | 48.61 |
| HOMOGENEOUS / 600s / B | 0.062 | 0.33 | 24.07 | 24.09 | 49.12 |
| HETEROGENEOUS / 150s / A | 29.726 | 58.48 | 51.50 | 94.29 | 549.11 |
| HETEROGENEOUS / 150s / B | 30.769 | 59.83 | 50.79 | 92.98 | 560.60 |
| HETEROGENEOUS / 240s / A | 20.669 | 41.51 | 51.16 | 93.66 | 405.89 |
| HETEROGENEOUS / 240s / B | 21.545 | 42.48 | 50.59 | 92.62 | 415.26 |
| HETEROGENEOUS / 450s / A | 1.363 | 2.82 | 49.84 | 91.24 | 80.79 |
| HETEROGENEOUS / 450s / B | 2.129 | 4.00 | 49.36 | 90.37 | 89.21 |
| HETEROGENEOUS / 600s / A | 0.157 | 0.71 | 38.85 | 71.12 | 65.83 |
| HETEROGENEOUS / 600s / B | 0.406 | 1.20 | 38.74 | 70.92 | 68.95 |

These capacity rows are descriptive equal-weight averages across workflows/delays/seeds. Service-specific offered load is a demand/capacity ratio; it is not observed utilization. Finite runs can have queues below nominal capacity.

## Mechanism and practical screens

At 150s, 6/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 540/540 pairs. This is not an equivalence test or causal mediation estimate.

At 240s, 7/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 537/540 pairs. This is not an equivalence test or causal mediation estimate.

At 450s, 13/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 435/540 pairs. This is not an equivalence test or causal mediation estimate.

At 600s, 16/18 mean-LOS marginal intervals fit inside the illustrative ±5%-of-A margin. Commitment imbalance is higher under B in 387/540 pairs. This is not an equivalence test or causal mediation estimate.

All recorded visits and services complete; independent event and paired-statistical checks must pass before this stage is accepted. No exploratory scenario is removed or tuned for holdout. No new routing algorithm or production change is proposed.
