# PA-2 — Deep comparative analysis of pre-arrival workload accounting

## 1. Introduction

This phase analyzes saved PA-Research observations only. Policy A counts pre-arrival assignments in ETA; Policy B excludes them from ETA but still assigns immediately and retains the identical QR, assignment, queue and dependency lifecycle. No simulator or benchmark was executed. No new policy was introduced.

## 2. Research questions

When does commitment accounting help, when does it impede observed scheduling, and why can LOS, READY-to-service and completion-window throughput disagree? The central distinction is between the total effect of the policy in these paired synthetic runs and evidence about individual mechanisms: the former is identified by the controlled comparison; the latter is generally descriptive because no mechanism was independently intervened upon.

## 3. Data and methodology

The audit selected **1,080 existing runs and 540 complete pairs**, covering 18 workflow/profile/delay cells with seeds 20261001–20261030. Only S1 (30–60 s), S2 (120–300 s), and S3 (300–900 s) enter statistical analyses. S0 is referenced only as the archived equality control; S4 is excluded. The original 2,728-file delivery manifest matched at audit. Source inventory and original verification are preserved in data-audit.json.

Each run contains 100 visits and 500 mandatory services. Inference uses 30 paired seeds per cell, never individual patients/steps as independent replications. Delta = B−A; positive time differences favor A. Means, sample SDs, two-sided Student-t intervals (df=29), raw p-values and per-seed win/tie/loss are recomputed from raw runs. Existing saved aggregate means, SDs, intervals and pair differences must match. Four Holm families are defined separately, each containing the 18 comparisons for one primary metric. Secondary mechanism comparisons are exploratory and unadjusted. Intervals shown remain the original unadjusted 95% intervals; Holm-adjusted p-values govern adjusted support. These families do not control all possible cross-metric or exploratory claims together.

All selected event logs are independently read in their stored order. At each ASSIGNED event, the pre-assignment READY set and per-room WAITING/CHECKED_IN/IN_PROGRESS counts are reconstructed. Candidate ETA is then derived with the audited formula and tie-breaking; both choices must match the recorded selected and alternate decision. This evaluates the archived state without advancing or generating events. Candidate ETA was **not originally recorded**; candidate fields are explicitly derived, not directly measured. Subsequent check-in and service timestamps are recorded evidence.

Physical wait = start−queue entry. READY-to-service = start−READY, including time spent doing other steps. LOS = visit completion−visit arrival. The full observation window ends at the last completed visit. Exact per-pair checks confirm **Delta mean LOS = 5 × Delta mean physical wait**: five steps per visit, identical paired travel and service totals, and no unassigned idle gaps imply LOS=sum(travel+queue wait+service). These endpoints are algebraically dependent.

Throughput = 100×3600/windowSeconds; utilizationPct = 100×totalServiceSeconds/(10×windowSeconds). Therefore utilization/throughput = totalServiceSeconds/36000, fixed within each pair. Their direction is the makespan direction, not an independent indication of patient experience. Mean pre-arrival occupancy also shares the fixed total travel-time numerator and changing window denominator.

Definitions for new diagnostics: idle-with-pre-arrivals is room-seconds with no service and at least one WAITING assignment; pre-arrival gap is the time-weighted absolute count difference between the two compatible rooms, averaged over five services; assignment gap is the final absolute count difference similarly averaged. Decision-time concentration records choosing a room with more pre-arrivals than its compatible sibling. An avoided-idle-committed alternative means the chosen room has physical workload while an eligible physically empty room has outstanding commitments. This is an observed selection pattern, not a counterfactual lost-service estimate.

## 4. Statistical comparison

| Outcome | Raw A / B favored | Holm A / B favored | Holm inconclusive |
| --- | --- | --- | --- |
| Average physical wait | 13 / 5 | 13 / 5 | 0 |
| P95 physical wait | 11 / 3 | 10 / 2 | 6 |
| Average LOS | 13 / 5 | 13 / 5 | 0 |
| Average READY-to-service | 17 / 1 | 17 / 1 | 0 |

### Average physical wait

| Cell | Mean A (s) | Mean B (s) | Delta (s) | Delta % | Paired SD (s) | 95% CI (s) | p raw | p Holm | B/tie/A |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Independent / Hom / S1 | 2256.19 | 2298.87 | +42.68 | +1.89 | 8.76 | [39.41, 45.96] | 5.875e-22 | 9.4e-21 | 0/0/30 |
| Independent / Hom / S2 | 2143.17 | 2169.03 | +25.85 | +1.21 | 18.02 | [19.12, 32.58] | 1.151e-08 | 6.905e-08 | 2/0/28 |
| Independent / Hom / S3 | 1835.60 | 1890.23 | +54.62 | +2.98 | 54.43 | [34.30, 74.95] | 6.381e-06 | 3.19e-05 | 6/0/24 |
| Independent / Het / S1 | 5122.16 | 5183.33 | +61.16 | +1.19 | 29.50 | [50.15, 72.18] | 3.407e-12 | 3.066e-11 | 0/0/30 |
| Independent / Het / S2 | 5013.61 | 4986.71 | -26.89 | -0.54 | 46.12 | [-44.12, -9.67] | 0.003372 | 0.01011 | 22/0/8 |
| Independent / Het / S3 | 4720.82 | 4518.91 | -201.91 | -4.28 | 78.25 | [-231.13, -172.69] | 1.544e-14 | 1.698e-13 | 30/0/0 |
| Sequential / Hom / S1 | 1499.23 | 1545.37 | +46.14 | +3.08 | 11.43 | [41.87, 50.41] | 1.07e-19 | 1.605e-18 | 0/0/30 |
| Sequential / Hom / S2 | 1498.16 | 1589.33 | +91.17 | +6.09 | 17.47 | [84.65, 97.69] | 8.519e-23 | 1.448e-21 | 0/0/30 |
| Sequential / Hom / S3 | 1542.35 | 1776.67 | +234.32 | +15.19 | 31.17 | [222.68, 245.96] | 2.778e-27 | 5e-26 | 0/0/30 |
| Sequential / Het / S1 | 4332.97 | 4371.04 | +38.07 | +0.88 | 19.10 | [30.94, 45.20] | 8.681e-12 | 6.945e-11 | 0/0/30 |
| Sequential / Het / S2 | 4323.97 | 4374.58 | +50.60 | +1.17 | 23.80 | [41.72, 59.49] | 1.876e-12 | 1.876e-11 | 0/0/30 |
| Sequential / Het / S3 | 4297.49 | 4395.10 | +97.61 | +2.27 | 36.85 | [83.85, 111.37] | 7.926e-15 | 9.512e-14 | 0/0/30 |
| Partial / Hom / S1 | 2658.24 | 2672.85 | +14.61 | +0.55 | 37.91 | [0.46, 28.77] | 0.0435 | 0.0435 | 10/0/20 |
| Partial / Hom / S2 | 2663.56 | 2391.82 | -271.74 | -10.20 | 69.36 | [-297.64, -245.84] | 2.413e-19 | 3.379e-18 | 30/0/0 |
| Partial / Hom / S3 | 2510.47 | 2079.40 | -431.07 | -17.17 | 144.50 | [-485.03, -377.12] | 3.624e-16 | 4.712e-15 | 30/0/0 |
| Partial / Het / S1 | 4764.03 | 4797.86 | +33.83 | +0.71 | 37.43 | [19.85, 47.80] | 2.912e-05 | 0.0001165 | 7/0/23 |
| Partial / Het / S2 | 4701.97 | 4635.26 | -66.70 | -1.42 | 41.56 | [-82.22, -51.18] | 1.13e-09 | 7.913e-09 | 29/0/1 |
| Partial / Het / S3 | 4531.34 | 4559.18 | +27.84 | +0.61 | 58.27 | [6.08, 49.59] | 0.01397 | 0.02793 | 10/0/20 |

### P95 physical wait

| Cell | Mean A (s) | Mean B (s) | Delta (s) | Delta % | Paired SD (s) | 95% CI (s) | p raw | p Holm | B/tie/A |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Independent / Hom / S1 | 2919.43 | 3058.48 | +139.04 | +4.76 | 39.41 | [124.33, 153.76] | 4.15e-18 | 6.64e-17 | 0/0/30 |
| Independent / Hom / S2 | 2773.25 | 3668.10 | +894.85 | +32.27 | 148.53 | [839.38, 950.31] | 1.498e-24 | 2.547e-23 | 0/0/30 |
| Independent / Hom / S3 | 2453.19 | 7581.80 | +5128.61 | +209.06 | 807.00 | [4827.27, 5429.96] | 3.302e-25 | 5.943e-24 | 0/0/30 |
| Independent / Het / S1 | 16660.00 | 17111.50 | +451.49 | +2.71 | 539.50 | [250.04, 652.95] | 8.055e-05 | 0.0007249 | 5/0/25 |
| Independent / Het / S2 | 16722.03 | 15697.22 | -1024.81 | -6.13 | 502.94 | [-1212.61, -837.01] | 5.165e-12 | 6.198e-11 | 30/0/0 |
| Independent / Het / S3 | 16721.06 | 13687.12 | -3033.95 | -18.14 | 1078.21 | [-3436.56, -2631.34] | 1.666e-15 | 2.332e-14 | 30/0/0 |
| Sequential / Hom / S1 | 10284.26 | 10301.82 | +17.56 | +0.17 | 64.23 | [-6.42, 41.54] | 0.1451 | 0.4353 | 10/0/20 |
| Sequential / Hom / S2 | 10273.17 | 10307.11 | +33.94 | +0.33 | 95.23 | [-1.62, 69.50] | 0.06061 | 0.2425 | 11/0/19 |
| Sequential / Hom / S3 | 10128.51 | 10659.18 | +530.67 | +5.24 | 425.54 | [371.77, 689.57] | 1.68e-07 | 1.848e-06 | 0/0/30 |
| Sequential / Het / S1 | 13286.83 | 13354.41 | +67.58 | +0.51 | 81.80 | [37.03, 98.12] | 9.48e-05 | 0.0007584 | 5/0/25 |
| Sequential / Het / S2 | 13275.16 | 13245.88 | -29.28 | -0.22 | 214.70 | [-109.45, 50.89] | 0.4612 | 0.4612 | 20/0/10 |
| Sequential / Het / S3 | 13194.02 | 13487.21 | +293.19 | +2.22 | 380.33 | [151.17, 435.20] | 0.0002181 | 0.001527 | 8/0/22 |
| Partial / Hom / S1 | 6810.56 | 6849.52 | +38.96 | +0.57 | 172.09 | [-25.30, 103.21] | 0.225 | 0.4499 | 15/0/15 |
| Partial / Hom / S2 | 6596.53 | 6988.91 | +392.38 | +5.95 | 790.45 | [97.22, 687.53] | 0.01094 | 0.06566 | 13/0/17 |
| Partial / Hom / S3 | 5932.73 | 8124.56 | +2191.84 | +36.94 | 773.42 | [1903.04, 2480.64] | 1.385e-15 | 2.077e-14 | 0/0/30 |
| Partial / Het / S1 | 13424.54 | 13629.35 | +204.81 | +1.53 | 227.50 | [119.86, 289.76] | 3.074e-05 | 0.0003074 | 6/0/24 |
| Partial / Het / S2 | 13475.59 | 14914.72 | +1439.13 | +10.68 | 622.91 | [1206.53, 1671.73] | 2.469e-13 | 3.209e-12 | 0/0/30 |
| Partial / Het / S3 | 12785.56 | 12497.13 | -288.42 | -2.26 | 676.54 | [-541.05, -35.80] | 0.02667 | 0.1333 | 20/0/10 |

### Average LOS

| Cell | Mean A (s) | Mean B (s) | Delta (s) | Delta % | Paired SD (s) | 95% CI (s) | p raw | p Holm | B/tie/A |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Independent / Hom / S1 | 13008.60 | 13222.02 | +213.42 | +1.64 | 43.81 | [197.06, 229.78] | 5.875e-22 | 9.4e-21 | 0/0/30 |
| Independent / Hom / S2 | 13267.62 | 13396.88 | +129.26 | +0.97 | 90.10 | [95.61, 162.91] | 1.151e-08 | 6.905e-08 | 2/0/28 |
| Independent / Hom / S3 | 13677.19 | 13950.31 | +273.12 | +2.00 | 272.14 | [171.50, 374.74] | 6.381e-06 | 3.19e-05 | 6/0/24 |
| Independent / Het / S1 | 28301.60 | 28607.42 | +305.82 | +1.08 | 147.48 | [250.75, 360.89] | 3.407e-12 | 3.066e-11 | 0/0/30 |
| Independent / Het / S2 | 28582.90 | 28448.43 | -134.47 | -0.47 | 230.62 | [-220.59, -48.36] | 0.003372 | 0.01011 | 22/0/8 |
| Independent / Het / S3 | 29066.39 | 28056.85 | -1009.54 | -3.47 | 391.24 | [-1155.63, -863.45] | 1.544e-14 | 1.698e-13 | 30/0/0 |
| Sequential / Hom / S1 | 9223.85 | 9454.54 | +230.70 | +2.50 | 57.16 | [209.35, 252.04] | 1.07e-19 | 1.605e-18 | 0/0/30 |
| Sequential / Hom / S2 | 10042.53 | 10498.39 | +455.86 | +4.54 | 87.34 | [423.24, 488.47] | 8.519e-23 | 1.448e-21 | 0/0/30 |
| Sequential / Hom / S3 | 12210.93 | 13382.52 | +1171.59 | +9.59 | 155.84 | [1113.39, 1229.78] | 2.778e-27 | 5e-26 | 0/0/30 |
| Sequential / Het / S1 | 24355.62 | 24545.98 | +190.36 | +0.78 | 95.50 | [154.70, 226.02] | 8.681e-12 | 6.945e-11 | 0/0/30 |
| Sequential / Het / S2 | 25134.73 | 25387.75 | +253.02 | +1.01 | 119.02 | [208.58, 297.47] | 1.876e-12 | 1.876e-11 | 0/0/30 |
| Sequential / Het / S3 | 26949.74 | 27437.79 | +488.05 | +1.81 | 184.26 | [419.24, 556.85] | 7.926e-15 | 9.512e-14 | 0/0/30 |
| Partial / Hom / S1 | 15018.87 | 15091.93 | +73.06 | +0.49 | 189.55 | [2.28, 143.84] | 0.0435 | 0.0435 | 10/0/20 |
| Partial / Hom / S2 | 15869.55 | 14510.85 | -1358.71 | -8.56 | 346.79 | [-1488.20, -1229.21] | 2.413e-19 | 3.379e-18 | 30/0/0 |
| Partial / Hom / S3 | 17051.54 | 14896.18 | -2155.36 | -12.64 | 722.50 | [-2425.15, -1885.58] | 3.624e-16 | 4.712e-15 | 30/0/0 |
| Partial / Het / S1 | 26510.96 | 26680.10 | +169.13 | +0.64 | 187.14 | [99.26, 239.01] | 2.912e-05 | 0.0001165 | 7/0/23 |
| Partial / Het / S2 | 27024.70 | 26691.19 | -333.51 | -1.23 | 207.81 | [-411.11, -255.91] | 1.13e-09 | 7.913e-09 | 29/0/1 |
| Partial / Het / S3 | 28119.01 | 28258.18 | +139.18 | +0.49 | 291.36 | [30.38, 247.97] | 0.01397 | 0.02793 | 10/0/20 |

### Average READY-to-service

| Cell | Mean A (s) | Mean B (s) | Delta (s) | Delta % | Paired SD (s) | 95% CI (s) | p raw | p Holm | B/tie/A |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Independent / Hom / S1 | 6958.77 | 7128.32 | +169.55 | +2.44 | 39.96 | [154.62, 184.47] | 2.716e-20 | 2.716e-19 | 0/0/30 |
| Independent / Hom / S2 | 7122.37 | 7819.69 | +697.32 | +9.79 | 62.90 | [673.83, 720.80] | 4.046e-32 | 6.878e-31 | 0/0/30 |
| Independent / Hom / S3 | 7441.54 | 9585.21 | +2143.67 | +28.81 | 238.84 | [2054.48, 2232.85] | 1.748e-29 | 2.797e-28 | 0/0/30 |
| Independent / Het / S1 | 11671.51 | 11841.17 | +169.66 | +1.45 | 62.73 | [146.23, 193.08] | 4.636e-15 | 3.709e-14 | 0/0/30 |
| Independent / Het / S2 | 11828.79 | 12564.42 | +735.62 | +6.22 | 85.98 | [703.52, 767.72] | 6.879e-29 | 1.032e-27 | 0/0/30 |
| Independent / Het / S3 | 12164.27 | 14338.58 | +2174.31 | +17.87 | 177.08 | [2108.19, 2240.44] | 2.133e-33 | 3.839e-32 | 0/0/30 |
| Sequential / Hom / S1 | 1544.20 | 1590.34 | +46.14 | +2.99 | 11.43 | [41.87, 50.41] | 1.07e-19 | 9.63e-19 | 0/0/30 |
| Sequential / Hom / S2 | 1707.93 | 1799.11 | +91.17 | +5.34 | 17.47 | [84.65, 97.69] | 8.519e-23 | 1.022e-21 | 0/0/30 |
| Sequential / Hom / S3 | 2141.61 | 2375.93 | +234.32 | +10.94 | 31.17 | [222.68, 245.96] | 2.778e-27 | 3.889e-26 | 0/0/30 |
| Sequential / Het / S1 | 4377.93 | 4416.00 | +38.07 | +0.87 | 19.10 | [30.94, 45.20] | 8.681e-12 | 4.34e-11 | 0/0/30 |
| Sequential / Het / S2 | 4533.75 | 4584.36 | +50.60 | +1.12 | 23.80 | [41.72, 59.49] | 1.876e-12 | 1.126e-11 | 0/0/30 |
| Sequential / Het / S3 | 4896.75 | 4994.36 | +97.61 | +1.99 | 36.85 | [83.85, 111.37] | 7.926e-15 | 5.548e-14 | 0/0/30 |
| Partial / Hom / S1 | 3514.58 | 3548.54 | +33.96 | +0.97 | 38.82 | [19.47, 48.46] | 4.518e-05 | 4.518e-05 | 7/0/23 |
| Partial / Hom / S2 | 3734.53 | 3626.49 | -108.04 | -2.89 | 63.73 | [-131.84, -84.24] | 3.455e-10 | 1.382e-09 | 28/0/2 |
| Partial / Hom / S3 | 4114.23 | 4267.42 | +153.19 | +3.72 | 109.50 | [112.30, 194.08] | 1.896e-08 | 5.688e-08 | 3/0/27 |
| Partial / Het / S1 | 6350.09 | 6409.20 | +59.11 | +0.93 | 47.45 | [41.40, 76.83] | 1.71e-07 | 3.42e-07 | 3/0/27 |
| Partial / Het / S2 | 6513.10 | 6690.06 | +176.96 | +2.72 | 38.36 | [162.63, 191.28] | 2.673e-21 | 2.94e-20 | 0/0/30 |
| Partial / Het / S3 | 6864.99 | 7421.50 | +556.51 | +8.11 | 103.60 | [517.82, 595.19] | 3.801e-23 | 4.942e-22 | 0/0/30 |

![Paired LOS differences](charts/paired-los-difference.png)

![Paired P95 differences](charts/paired-p95-wait-difference.png)

![Paired READY-to-service differences](charts/paired-ready-to-service-difference.png)

![LOS heatmap](charts/los-percentage-heatmap.png)

## 5. Sequential / Hom / S3 case study

**Q1 — Why does A outperform B here?** The sequential DAG offers only one next step, so the policies differ exclusively in room choice. This removes step-order differences as an explanation in this case. Same-state room-only disagreement is about 44.1% on either trajectory; matched clinical-service room disagreement is 49.85%, which is a different, accumulated-trajectory measure.

B chooses a room with more outstanding pre-arrivals than its compatible sibling in **63.4%** of decisions, versus **15.6%** for A. The mean absolute final assignment gap rises from **2.49 to 9.47 patients** per service pair; the time-weighted outstanding-commitment gap rises from **0.53 to 1.78**. Mean run maxima increase from **33.73 to 53.53 pre-arrivals in one room**, and from **45.43 to 57.47 physically queued patients in one room**. The recorded first common-state divergence demonstrates the immediate cause of different choices: B sees zero physical workload in a room already carrying travelling patients and selects it again under the display/sort tie-break.

The consequences propagate through the fixed chain. Service A's mean physical wait increases from **6,686.3 to 7,320.7 s**, and every subsequent service also has higher physical waiting under B. Service A's final completion moves from **15,610.1 to 19,212.7 s**; the final visit completion window increases from **20,527.8 to 23,382.6 s**. There is no READY-to-assignment gap: each successive step is assigned as soon as its predecessor completes. The extra room waiting therefore delays all downstream dependencies.

Unused capacity does not support an A-avoidance explanation here: B has **30,050.0 idle-with-pre-arrival room-seconds**, versus **13,091.2** for A. These are sums over rooms, not elapsed hospital minutes, and not independently identified avoidable losses. The evidence supports commitment awareness and room concentration as the observed pathway, but does not separately estimate the causal contribution of each concentration statistic. Across seeds, A's LOS is **203.52 min** versus B's **223.04 min**; B−A is **19.53 min**, unadjusted 95% CI **[18.56, 20.50]**, with the difference retained after Holm adjustment.


| Metric (seconds unless rate/%) | A | B | B−A | 95% CI | Holm p (primary) / raw p (secondary) |
| --- | --- | --- | --- | --- | --- |
| losSeconds | 12210.929 | 13382.516 | +1171.586 | [1113.393, 1229.780] | 5e-26 |
| p95PhysicalWaitSeconds | 10128.508 | 10659.180 | +530.673 | [371.772, 689.573] | 1.848e-06 |
| readyToServiceSeconds | 2141.614 | 2375.932 | +234.317 | [222.679, 245.956] | 3.889e-26 |
| throughputPerHour | 17.538 | 15.416 | -2.122 | [-2.343, -1.902] | 2.46e-18 |
| utilizationPct | 73.213 | 64.353 | -8.860 | [-9.779, -7.941] | 2.422e-18 |

Representative seed **20261021** minimizes distance to the median of 30 paired LOS differences, breaking ties by smallest seed. Median Delta=1142.087 s; selected Delta=1147.457 s; distance=5.370 s. This represents the central LOS effect, not necessarily every secondary metric. Focus patient P002: Lexicographically first patient with differing step order, else patient at first same-state selector divergence on A trajectory.

| Diagnostic (run mean over 30 seeds) | A | B | B−A |
| --- | --- | --- | --- |
| sameStateStepDisagreementRate | 0.000 | 0.000 | 0.000 |
| sameStateRoomOnlyDisagreementRate | 0.441 | 0.441 | 0.001 |
| selectedMorePreThanSiblingRate | 0.156 | 0.634 | 0.478 |
| selectedPhysicallyEmptyCommittedRate | 0.148 | 0.368 | 0.220 |
| avoidedIdleCommittedAlternativeRate | 0.038 | 0.000 | -0.038 |
| assignmentGap | 2.493 | 9.467 | 6.973 |
| prearrivalGapTimeMean | 0.533 | 1.779 | 1.246 |
| maxPrearrivalSingleRoom | 33.733 | 53.533 | 19.800 |
| maxPhysicalQueueSingleRoom | 45.433 | 57.467 | 12.033 |
| idleWithPrearrivalRoomSeconds | 13091.217 | 30050.032 | 16958.815 |
| makespanSeconds | 20527.760 | 23382.605 | 2854.845 |
| completionP50Seconds | 12730.363 | 13866.556 | 1136.193 |
| completionP95Seconds | 19697.829 | 21953.749 | 2255.920 |
| tailAfter95Seconds | 829.932 | 1428.856 | 598.924 |
| readyMeanAfterArrivalSeconds | 7498.726 | 8166.826 | 668.100 |
| startMeanAfterArrivalSeconds | 9640.340 | 10542.757 | 902.417 |
| readyToAssignmentSeconds | 0.000 | 0.000 | 0.000 |

Room-level means across the 30 saved runs:

| Room | Assignments A/B | Busy seconds A/B | Idle seconds A/B | Physical wait seconds A/B |
| --- | --- | --- | --- | --- |
| ROOM_A_1 | 50.33 / 38.60 | 15117.93 / 11607.17 | 5409.83 / 11775.44 | 6734.32 / 5245.24 |
| ROOM_A_2 | 49.67 / 61.40 | 14924.87 / 18435.63 | 5602.89 / 4946.97 | 6637.08 / 8554.82 |
| ROOM_B_1 | 50.97 / 52.77 | 15320.03 / 15898.10 | 5207.73 / 7484.51 | 377.23 / 487.51 |
| ROOM_B_2 | 49.03 / 47.23 | 14793.27 / 14215.20 | 5734.49 / 9167.41 | 274.10 / 441.68 |
| ROOM_C_1 | 51.23 / 52.87 | 15416.10 / 15923.80 | 5111.66 / 7458.81 | 309.69 / 415.32 |
| ROOM_C_2 | 48.77 / 47.13 | 14687.57 / 14179.87 | 5840.19 / 9202.74 | 214.05 / 357.95 |
| ROOM_D_1 | 51.57 / 53.33 | 15496.60 / 15999.60 | 5031.16 / 7383.01 | 276.35 / 392.10 |
| ROOM_D_2 | 48.43 / 46.67 | 14579.00 / 14076.00 | 5948.76 / 9306.61 | 187.94 / 341.45 |
| ROOM_E_1 | 52.13 / 53.30 | 15597.53 / 15979.60 | 4930.23 / 7403.01 | 234.53 / 369.91 |
| ROOM_E_2 | 47.87 / 46.70 | 14352.87 / 13970.80 | 6174.89 / 9411.81 | 167.32 / 306.63 |

Service-level timing means (seconds after visit arrival for READY/start; physical wait is a duration):

| Service | READY A/B | Start A/B | Physical wait A/B |
| --- | --- | --- | --- |
| SERVICE_A | 0.00 / 0.00 | 7285.94 / 7920.38 | 6686.30 / 7320.73 |
| SERVICE_B | 7586.37 / 8220.80 | 8515.18 / 9288.98 | 326.64 / 466.02 |
| SERVICE_C | 8816.31 / 9590.12 | 9680.23 / 10578.91 | 263.03 / 387.90 |
| SERVICE_D | 9981.27 / 10879.94 | 10808.92 / 11842.51 | 233.40 / 368.31 |
| SERVICE_E | 11109.68 / 12143.26 | 11911.43 / 13083.01 | 202.37 / 340.38 |

![Patient timeline](charts/case-a-patient-timeline.png)

![Hospital timeline](charts/case-a-hospital-timeline.png)

![Room idle timeline](charts/case-a-room-idle-timeline.png)

Recorded focus-patient timestamps (minutes from simulation origin; READY/assignment/check-in/queue/start/end are recorded, durations between them are derived):

| Policy | Step | READY | Assigned | Check-in | Queue | Start | End |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | SERVICE_A | 0.17 | 0.17 | 6.86 | 6.86 | 6.86 | 12.29 |
| A | SERVICE_B | 12.29 | 12.29 | 17.39 | 17.39 | 17.39 | 22.78 |
| A | SERVICE_C | 22.78 | 22.78 | 31.56 | 31.56 | 31.56 | 37.39 |
| A | SERVICE_D | 37.39 | 37.39 | 51.85 | 51.85 | 54.70 | 59.30 |
| A | SERVICE_E | 59.30 | 59.30 | 70.99 | 70.99 | 70.99 | 76.87 |
| B | SERVICE_A | 0.17 | 0.17 | 6.86 | 6.86 | 6.86 | 12.29 |
| B | SERVICE_B | 12.29 | 12.29 | 17.39 | 17.39 | 17.39 | 22.78 |
| B | SERVICE_C | 22.78 | 22.78 | 31.56 | 31.56 | 31.56 | 37.39 |
| B | SERVICE_D | 37.39 | 37.39 | 51.85 | 51.85 | 51.85 | 56.45 |
| B | SERVICE_E | 56.45 | 56.45 | 68.14 | 68.14 | 68.14 | 74.02 |

The first divergence with verified identical preceding history and reconstructed state occurs at 10.0 s for P002. A selects SERVICE_A/ROOM_A_2; B selects SERVICE_A/ROOM_A_1. Its reconstructed candidates are:

| Step | Room | Pre-arrival | Checked-in | In-progress | ETA A (s) | ETA B (s) |
| --- | --- | --- | --- | --- | --- | --- |
| SERVICE_A | ROOM_A_1 | 1 | 0 | 0 | 300 | 0 |
| SERVICE_A | ROOM_A_2 | 0 | 0 | 0 | 0 | 0 |

Detailed candidates, all room-state intervals, the complete representative patient records and later service timestamps are in `case-a-timeline.json`. The CSV timeline and compressed per-run decision reconstructions retain provenance.

## 6. Partial / Hom / S3 case study

**Q2 — Why does B outperform A here?** The important observed difference is the scheduling of the two prerequisite branches and the final merge service E, not superior room balance. Under A, all 3,000 visits across these 30 runs follow one complete branch before the other: **A→C→B→D→E** (1,518 visits) or **B→D→A→C→E** (1,482). Under B, **642/3,000 visits (21.4%)** interleave the branches as A→B→C→D→E or A→B→D→C→E; the remainder finish one branch first. B initially selects Service A for **78.27%** of patients, versus **50.6%** for A. These are actual chosen-step differences, not just room swaps.

Same-state step disagreement is **9.8% on A's trajectory and 13.2% on B's**. Across the realized trajectories, **60.3 patients per run** change step order, with **43.95% of matched ordinal steps** differing. These comparisons occur at different times and must not be treated as identical-state experiments.

The most informative consequence is earlier use of the merge stage. Mean first service start at E is **9,699.7 s (161.66 min)** under A and **4,640.1 s (77.34 min)** under B. The 10th-percentile E check-in is **10,661.5 versus 7,611.5 s**, while its 90th percentile is later under B (**18,249.6 versus 16,783.9 s**). Thus B's observed E arrivals span a wider part of the day, rather than merely shifting every arrival earlier. Mean E readiness is almost unchanged (**12,677.2 versus 12,702.3 s**), yet E physical waiting falls from **3,475.5 to 1,295.0 s**. E is the last-completing service in every run. Its final completion moves from **25,069.4 to 23,510.2 s**. This is strong descriptive evidence for a DAG/merge-scheduling pathway; an isolated causal contribution of branch interleaving is not established.

The five service-specific physical-wait changes are approximately **+1,371.5, −2,312.9, +628.5, +338.2, −2,180.5 s** for A–E. Their sum is the **−2,155.4 s LOS difference**. B's worse waits in some rooms are outweighed by its gains at Service B and terminal E. B still has greater final assignment imbalance (**3.60 versus 1.37**), larger peak physical queues (**38.83 versus 24.30**), and more idle-with-pre-arrival room-seconds (**13,414.1 versus 7,177.1**). Those observations contradict a simple explanation that B wins by improving balance or eliminating A's unused committed capacity.

**Why does B's READY-to-service become worse while LOS improves?** Average start time relative to visit arrival increases by **400.14 s**, while average READY time increases by **246.95 s**. Their difference is exactly **+153.19 s READY-to-service**. A performs many nonfinal steps earlier; B delays some of those starts but substantially reduces the final merge wait. Mean READY-to-assignment rises from **1,004.49 to 1,588.75 s** because other eligible services are performed first. This is not deferred assignment: both policies immediately assign one eligible step whenever the visit is free. The unselected READY steps simply remain eligible. Final completion and the average of five readiness-to-start intervals are different endpoints, so the opposite directions are arithmetically consistent. B's LOS is **248.27 versus 284.19 min** (−12.64% relative to A), with Holm-supported evidence.


| Metric (seconds unless rate/%) | A | B | B−A | 95% CI | Holm p (primary) / raw p (secondary) |
| --- | --- | --- | --- | --- | --- |
| losSeconds | 17051.543 | 14896.182 | -2155.361 | [-2425.146, -1885.575] | 4.712e-15 |
| p95PhysicalWaitSeconds | 5932.726 | 8124.564 | +2191.838 | [1903.039, 2480.637] | 2.077e-14 |
| readyToServiceSeconds | 4114.229 | 4267.419 | +153.189 | [112.301, 194.078] | 5.688e-08 |
| throughputPerHour | 14.362 | 15.329 | +0.967 | [0.761, 1.172] | 1.55e-10 |
| utilizationPct | 59.953 | 63.994 | +4.041 | [3.178, 4.904] | 1.73e-10 |

Representative seed **20261019** minimizes distance to the median of 30 paired LOS differences, breaking ties by smallest seed. Median Delta=-2105.277 s; selected Delta=-2035.015 s; distance=70.261 s. This represents the central LOS effect, not necessarily every secondary metric. Focus patient P001: Lexicographically first patient with differing step order, else patient at first same-state selector divergence on A trajectory.

| Diagnostic (run mean over 30 seeds) | A | B | B−A |
| --- | --- | --- | --- |
| sameStateStepDisagreementRate | 0.098 | 0.132 | 0.034 |
| sameStateRoomOnlyDisagreementRate | 0.393 | 0.420 | 0.027 |
| selectedMorePreThanSiblingRate | 0.163 | 0.676 | 0.512 |
| selectedPhysicallyEmptyCommittedRate | 0.123 | 0.323 | 0.199 |
| avoidedIdleCommittedAlternativeRate | 0.035 | 0.000 | -0.035 |
| assignmentGap | 1.373 | 3.600 | 2.227 |
| prearrivalGapTimeMean | 0.402 | 1.859 | 1.457 |
| maxPrearrivalSingleRoom | 18.067 | 41.967 | 23.900 |
| maxPhysicalQueueSingleRoom | 24.300 | 38.833 | 14.533 |
| idleWithPrearrivalRoomSeconds | 7177.148 | 13414.069 | 6236.921 |
| makespanSeconds | 25069.417 | 23510.209 | -1559.208 |
| completionP50Seconds | 17480.343 | 15730.214 | -1750.129 |
| completionP95Seconds | 24228.119 | 22471.616 | -1756.504 |
| tailAfter95Seconds | 841.298 | 1038.594 | 197.296 |
| readyMeanAfterArrivalSeconds | 5593.782 | 5840.734 | 246.951 |
| startMeanAfterArrivalSeconds | 9708.011 | 10108.152 | 400.141 |
| readyToAssignmentSeconds | 1004.492 | 1588.754 | 584.262 |

Room-level means across the 30 saved runs:

| Room | Assignments A/B | Busy seconds A/B | Idle seconds A/B | Physical wait seconds A/B |
| --- | --- | --- | --- | --- |
| ROOM_A_1 | 50.27 / 50.30 | 15117.00 / 15124.90 | 9952.42 / 8385.31 | 4309.87 / 5614.29 |
| ROOM_A_2 | 49.73 / 49.70 | 14925.80 / 14917.90 | 10143.62 / 8592.31 | 4203.66 / 5632.25 |
| ROOM_B_1 | 50.40 / 52.00 | 15145.17 / 15614.03 | 9924.25 / 7896.18 | 4243.10 / 2411.77 |
| ROOM_B_2 | 49.60 / 48.00 | 14968.13 / 14499.27 | 10101.28 / 9010.94 | 4175.43 / 1341.44 |
| ROOM_C_1 | 50.90 / 51.50 | 15309.60 / 15521.80 | 9759.82 / 7988.41 | 361.41 / 961.68 |
| ROOM_C_2 | 49.10 / 48.50 | 14794.07 / 14581.87 | 10275.35 / 8928.34 | 258.01 / 914.67 |
| ROOM_D_1 | 51.10 / 51.53 | 15321.63 / 15489.83 | 9747.78 / 8020.38 | 354.95 / 668.24 |
| ROOM_D_2 | 48.90 / 48.47 | 14753.97 / 14585.77 | 10315.45 / 8924.44 | 243.88 / 607.14 |
| ROOM_E_1 | 50.50 / 52.73 | 15107.40 / 15802.67 | 9962.02 / 7707.54 | 3529.11 / 1248.89 |
| ROOM_E_2 | 49.50 / 47.27 | 14843.00 / 14147.73 | 10226.42 / 9362.48 | 3421.04 / 1344.18 |

Service-level timing means (seconds after visit arrival for READY/start; physical wait is a duration):

| Service | READY A/B | Start A/B | Physical wait A/B |
| --- | --- | --- | --- |
| SERVICE_A | 0.00 / 0.00 | 7320.64 / 7446.62 | 4256.60 / 5627.97 |
| SERVICE_B | 0.00 / 0.00 | 7369.55 / 8453.21 | 4209.32 / 1896.41 |
| SERVICE_C | 7621.07 / 7747.05 | 8532.50 / 9848.73 | 310.53 / 938.97 |
| SERVICE_D | 7670.68 / 8754.34 | 8565.33 / 10195.52 | 300.40 / 638.61 |
| SERVICE_E | 12677.16 / 12702.28 | 16752.04 / 14596.68 | 3475.51 / 1295.03 |

![Patient timeline](charts/case-b-patient-timeline.png)

![Hospital timeline](charts/case-b-hospital-timeline.png)

![Room idle timeline](charts/case-b-room-idle-timeline.png)

Recorded focus-patient timestamps (minutes from simulation origin; READY/assignment/check-in/queue/start/end are recorded, durations between them are derived):

| Policy | Step | READY | Assigned | Check-in | Queue | Start | End |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | SERVICE_A | 0.00 | 0.00 | 7.74 | 7.74 | 12.39 | 17.61 |
| A | SERVICE_C | 17.61 | 17.61 | 27.26 | 27.26 | 27.26 | 31.56 |
| A | SERVICE_B | 0.00 | 31.56 | 38.60 | 38.60 | 138.58 | 144.33 |
| A | SERVICE_D | 144.33 | 144.33 | 149.40 | 149.40 | 153.59 | 158.53 |
| A | SERVICE_E | 158.53 | 158.53 | 168.94 | 168.94 | 168.94 | 173.97 |
| B | SERVICE_A | 0.00 | 0.00 | 7.74 | 7.74 | 12.39 | 17.61 |
| B | SERVICE_B | 0.00 | 17.61 | 24.64 | 24.64 | 95.62 | 101.37 |
| B | SERVICE_D | 101.37 | 101.37 | 106.45 | 106.45 | 106.45 | 111.38 |
| B | SERVICE_C | 17.61 | 111.38 | 121.04 | 121.04 | 140.63 | 144.93 |
| B | SERVICE_E | 144.93 | 144.93 | 155.34 | 155.34 | 156.59 | 161.63 |

The first divergence with verified identical preceding history and reconstructed state occurs at 10.0 s for P002. A selects SERVICE_A/ROOM_A_2; B selects SERVICE_A/ROOM_A_1. Its reconstructed candidates are:

| Step | Room | Pre-arrival | Checked-in | In-progress | ETA A (s) | ETA B (s) |
| --- | --- | --- | --- | --- | --- | --- |
| SERVICE_A | ROOM_A_1 | 1 | 0 | 0 | 300 | 0 |
| SERVICE_A | ROOM_A_2 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_B | ROOM_B_1 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_B | ROOM_B_2 | 0 | 0 | 0 | 0 | 0 |

Detailed candidates, all room-state intervals, the complete representative patient records and later service timestamps are in `case-b-timeline.json`. The CSV timeline and compressed per-run decision reconstructions retain provenance.

## 7. Independent / Het / S3 case study

**Q3 — Why can B improve patient waiting but lower throughput?** B improves mean LOS by **1,009.5 s (16.83 min, 3.47%)** and run-level P95 physical waiting by approximately **3,033.9 s (50.57 min, 18.14%)**. Nevertheless, its mean makespan increases from **46,260.8 to 49,058.6 s**, an extension of **46.63 min**. With exactly 100 completed visits, a longer last-completion window necessarily lowers reported throughput; fixed total service work makes utilization move in the same direction. Neither is an independent measure of the average patient's outcome.

All five steps are initially READY. B initially chooses only Service A or B (78.27% and 21.73%); A spreads first choices across all five services. Ignoring pre-arrivals leaves physically empty candidates tied at zero and activates the display-order tie-break even when service durations differ. Across trajectories, **96.77 patients per run** change their step order and **70.41%** of matched ordinal steps differ. Same-state step disagreement is **36.8% on A's trajectory and 19.9% on B's**.

Service D has a 900-second expected duration and sets the final completion in **all 30 runs under each policy**. Mean first D service starts at **558.6 s under A and 3,190.4 s under B**—a **43.86-minute** delay. D's mean ordinal position shifts from **4.06 to 4.53**; its last completion determines the longer B window. These directly recorded scheduling patterns support an association between later use of the slow service and the throughput penalty. They do not isolate D ordering from all other policy effects.

The tail evidence is more specific than “one late outlier.” B has an average **6.17 visits** finishing after A's last completion, but its **95th completion percentile is already 2,833.7 s later**. Its final-five-completion gap is actually **35.8 s shorter**. Exact decomposition: **2,797.8 s makespan increase = 2,833.7 s P95-completion increase − 35.8 s tail-gap change**. Thus an extension confined to the last one or five patients is unsupported. A broader late-completion shift is observed.

Mean and tail outcomes are heterogeneous across patients: B has lower LOS for **53.9 of 100 matched patients on average**. By arrival-order quartile, mean LOS differences B−A are **+1,082.9, +1,889.1, −657.6 and −6,352.6 s**. Large gains for later-arriving patients offset costs for earlier groups in the overall mean, while the slow-service completion window is longer.

Here every step's READY time equals visit arrival. B's average service start relative to arrival is **2,174.31 s later**, so its average READY-to-service is worse by exactly the same amount. A step can spend less time physically queued because it is assigned later in the patient's service order, while starting later overall. Again B assigns immediately at each routing opportunity; it does not defer assignment as a policy. Shorter average LOS does not imply earlier average intermediate starts or a shorter maximum completion time.


| Metric (seconds unless rate/%) | A | B | B−A | 95% CI | Holm p (primary) / raw p (secondary) |
| --- | --- | --- | --- | --- | --- |
| losSeconds | 29066.391 | 28056.853 | -1009.538 | [-1155.630, -863.447] | 1.698e-13 |
| p95PhysicalWaitSeconds | 16721.065 | 13687.117 | -3033.948 | [-3436.556, -2631.339] | 2.332e-14 |
| readyToServiceSeconds | 12164.267 | 14338.582 | +2174.315 | [2108.193, 2240.436] | 3.839e-32 |
| throughputPerHour | 7.783 | 7.339 | -0.444 | [-0.479, -0.410] | 1.004e-21 |
| utilizationPct | 53.313 | 50.269 | -3.044 | [-3.280, -2.807] | 8.497e-22 |

Representative seed **20261016** minimizes distance to the median of 30 paired LOS differences, breaking ties by smallest seed. Median Delta=-1058.993 s; selected Delta=-1114.409 s; distance=55.416 s. This represents the central LOS effect, not necessarily every secondary metric. Focus patient P001: Lexicographically first patient with differing step order, else patient at first same-state selector divergence on A trajectory.

| Diagnostic (run mean over 30 seeds) | A | B | B−A |
| --- | --- | --- | --- |
| sameStateStepDisagreementRate | 0.368 | 0.199 | -0.169 |
| sameStateRoomOnlyDisagreementRate | 0.259 | 0.380 | 0.121 |
| selectedMorePreThanSiblingRate | 0.143 | 0.660 | 0.517 |
| selectedPhysicallyEmptyCommittedRate | 0.093 | 0.318 | 0.225 |
| avoidedIdleCommittedAlternativeRate | 0.060 | 0.000 | -0.060 |
| assignmentGap | 1.013 | 2.560 | 1.547 |
| prearrivalGapTimeMean | 0.275 | 0.942 | 0.667 |
| maxPrearrivalSingleRoom | 12.900 | 41.967 | 29.067 |
| maxPhysicalQueueSingleRoom | 26.400 | 38.867 | 12.467 |
| idleWithPrearrivalRoomSeconds | 5353.918 | 11404.768 | 6050.850 |
| makespanSeconds | 46260.802 | 49058.644 | 2797.842 |
| completionP50Seconds | 27975.774 | 28213.307 | 237.533 |
| completionP95Seconds | 43700.610 | 46534.291 | 2833.682 |
| tailAfter95Seconds | 2560.192 | 2524.353 | -35.839 |
| readyMeanAfterArrivalSeconds | 0.000 | 0.000 | 0.000 |
| startMeanAfterArrivalSeconds | 12164.267 | 14338.582 | 2174.315 |
| readyToAssignmentSeconds | 6844.184 | 9220.406 | 2376.222 |

Room-level means across the 30 saved runs:

| Room | Assignments A/B | Busy seconds A/B | Idle seconds A/B | Physical wait seconds A/B |
| --- | --- | --- | --- | --- |
| ROOM_A_1 | 50.47 / 51.10 | 15115.87 / 15358.90 | 31144.94 / 33699.74 | 2539.80 / 4309.27 |
| ROOM_A_2 | 49.53 / 48.90 | 14926.93 / 14683.90 | 31333.87 / 34374.74 | 2495.36 / 4673.49 |
| ROOM_B_1 | 50.27 / 51.07 | 30273.33 / 30739.70 | 15987.47 / 18318.94 | 5269.84 / 6620.49 |
| ROOM_B_2 | 49.73 / 48.93 | 29951.80 / 29485.43 | 16309.00 / 19573.21 | 5114.55 / 4339.40 |
| ROOM_C_1 | 50.23 / 50.77 | 21159.17 / 21369.37 | 25101.64 / 27689.28 | 3522.84 / 2756.24 |
| ROOM_C_2 | 49.77 / 49.23 | 20985.37 / 20775.17 | 25275.44 / 28283.48 | 3381.66 / 2731.77 |
| ROOM_D_1 | 50.27 / 50.43 | 45405.47 / 45421.80 | 855.34 / 3636.84 | 10334.58 / 8671.36 |
| ROOM_D_2 | 49.73 / 49.57 | 44819.47 / 44803.13 | 1441.34 / 4255.51 | 10098.26 / 8620.29 |
| ROOM_E_1 | 50.37 / 52.03 | 12099.70 / 12489.93 | 34161.10 / 36568.71 | 2260.15 / 1191.20 |
| ROOM_E_2 | 49.63 / 47.97 | 11860.33 / 11470.10 | 34400.47 / 37588.54 | 2191.57 / 1215.02 |

Service-level timing means (seconds after visit arrival for READY/start; physical wait is a duration):

| Service | READY A/B | Start A/B | Physical wait A/B |
| --- | --- | --- | --- |
| SERVICE_A | 0.00 / 0.00 | 7414.37 / 7570.62 | 2517.45 / 4497.78 |
| SERVICE_B | 0.00 / 0.00 | 14830.72 / 15897.34 | 5192.10 / 5505.66 |
| SERVICE_C | 0.00 / 0.00 | 10425.64 / 12834.42 | 3451.95 / 2742.97 |
| SERVICE_D | 0.00 / 0.00 | 22253.10 / 25068.86 | 10216.97 / 8646.29 |
| SERVICE_E | 0.00 / 0.00 | 5897.50 / 10321.67 | 2225.61 / 1201.86 |

![Patient timeline](charts/case-c-patient-timeline.png)

![Hospital timeline](charts/case-c-hospital-timeline.png)

![Room idle timeline](charts/case-c-room-idle-timeline.png)

Recorded focus-patient timestamps (minutes from simulation origin; READY/assignment/check-in/queue/start/end are recorded, durations between them are derived):

| Policy | Step | READY | Assigned | Check-in | Queue | Start | End |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | SERVICE_A | 0.00 | 0.00 | 8.91 | 8.91 | 8.91 | 14.86 |
| A | SERVICE_E | 0.00 | 14.86 | 27.69 | 27.69 | 79.24 | 83.44 |
| A | SERVICE_C | 0.00 | 83.44 | 93.02 | 93.02 | 139.26 | 146.40 |
| A | SERVICE_D | 0.00 | 146.40 | 152.79 | 152.79 | 212.83 | 225.98 |
| A | SERVICE_B | 0.00 | 225.98 | 237.39 | 237.39 | 365.29 | 374.87 |
| B | SERVICE_A | 0.00 | 0.00 | 8.91 | 8.91 | 18.55 | 24.50 |
| B | SERVICE_B | 0.00 | 24.50 | 35.91 | 35.91 | 53.42 | 63.00 |
| B | SERVICE_D | 0.00 | 63.00 | 69.40 | 69.40 | 84.01 | 97.16 |
| B | SERVICE_C | 0.00 | 97.16 | 106.74 | 106.74 | 119.62 | 126.75 |
| B | SERVICE_E | 0.00 | 126.75 | 139.58 | 139.58 | 162.00 | 166.20 |

The first divergence with verified identical preceding history and reconstructed state occurs at 10.0 s for P002. A selects SERVICE_A/ROOM_A_2; B selects SERVICE_A/ROOM_A_1. Its reconstructed candidates are:

| Step | Room | Pre-arrival | Checked-in | In-progress | ETA A (s) | ETA B (s) |
| --- | --- | --- | --- | --- | --- | --- |
| SERVICE_A | ROOM_A_1 | 1 | 0 | 0 | 300 | 0 |
| SERVICE_A | ROOM_A_2 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_B | ROOM_B_1 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_B | ROOM_B_2 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_C | ROOM_C_1 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_C | ROOM_C_2 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_D | ROOM_D_1 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_D | ROOM_D_2 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_E | ROOM_E_1 | 0 | 0 | 0 | 0 | 0 |
| SERVICE_E | ROOM_E_2 | 0 | 0 | 0 | 0 | 0 |

Detailed candidates, all room-state intervals, the complete representative patient records and later service timestamps are in `case-c-timeline.json`. The CSV timeline and compressed per-run decision reconstructions retain provenance.

## 8. Routing decision analysis

There are 500 decisions per run and 540,000 selected decisions in scope. The selected and alternate choices yield 1,080,000 exact reconstruction checks. Same-state step differences and same-step room-only differences are counted separately on each trajectory. Matched patient/service room comparison always aligns the same clinical service, while matched patient/ordinal step comparison asks whether the first, second, etc. chosen services differ. Ordinal observations usually occur at different times and states; neither matched-trajectory measure is a same-state causal comparison.

![Policy disagreement](charts/policy-disagreement.png)

![Workload and assignment imbalance](charts/workload-and-assignment-imbalance.png)

## 9. Event timeline analysis

Representative seed and patient rules are deterministic and documented above. Gray hatched room intervals directly identify idle capacity while pre-arrivals are outstanding. A long idle-with-commitments interval does not itself establish that another policy could have filled it: the relevant patient may still be travelling, and no alternative future arrivals are invented. Hospital queue and completion curves cover the entire archived observation window. Uncompressed case timelines distinguish recorded timestamps from reconstructed intervals and candidates.

![Patient LOS distributions](charts/patient-los-distributions.png)

![Physical wait distributions](charts/physical-wait-distributions.png)

![Completion distributions](charts/visit-completion-distributions.png)

## 10. Mechanism evaluation

See mechanism-analysis.json and the interpretation supplement below. Mechanism attribution is descriptive unless it refers to an exact identity or directly recorded choice/state.

## 11. Statistical limitations

Thirty seeds per cell support paired analysis within the fixed workload; the same seeds across cells imply cross-cell correlations. Holm is valid without independence but its families are metric-specific, not all conceivable analyses. LOS and mean physical wait are algebraically linked; throughput and utilization are linked by fixed service work. Secondary comparisons are exploratory. Failure to reject is not equivalence. Representative seeds are chosen by median LOS effect and cannot represent all queue tails. ECDFs pool patient/step observations descriptively, with no independent-patient confidence intervals.

The synthetic batch is highly loaded (100 arrivals every 10 s), with five mandatory services, ten always-available rooms, keyed independent service durations, successful QR check-in, no no-shows, no staffing interruptions or manual priorities, and room-independent travel. Candidate reconstruction tests selector equivalence on observed states; it does not establish unseen counterfactual future outcomes or applicability to live hospital traffic.

## 12. Practical implications

The current SYSTEM policy should not be changed on this evidence alone. The paired experiment establishes conditional effects in this synthetic model, not a universally better production policy or the value of a new mixed policy. It shows why pre-arrival accounting is a meaningful design choice, and why evaluation must include DAG scheduling, patient tails and service capacity rather than a single average.

## 13. Conclusion

The interpretation supplement gives the scenario-specific answers and mechanism classifications. No production recommendation to switch is made.

## 14. Future work

Before considering a change: calibrate arrivals, travel/check-in delays and service variability against real operational data; include staffing, no-shows, token expiry, queue priorities and room geography; predefine clinical/practical effect thresholds and outcome priorities; validate over independent workload/seed sets; measure intermediate commitment concentrations and idle opportunity; and use an appropriately governed prospective shadow or staged evaluation. Mechanism-isolating interventions and alternative load levels would be needed to distinguish room commitment effects from DAG order effects. None of those experiments is run in PA-2.

## Interpretation supplement

### Evidence classification across the proposed mechanisms

| Mechanism | Classification | What the data establish—and do not establish |
|---|---|---|
| M1: outstanding commitment awareness | Directly observed choices; outcome pathway supported by descriptive association | B repeatedly selects more-committed siblings and has greater commitment/final assignment concentration in all three cases. This fits the sequential penalty but is not sufficient to predict LOS: B wins the partial case despite worse concentration. |
| M2: premature room avoidance | Avoided alternatives and idle-with-commitment intervals directly observed; avoidable loss plausible but not established | A sometimes selects a physically loaded room while an idle committed alternative exists (3.8%, 3.5%, 6.0% in cases A/B/C), but A has fewer idle-with-commitment room-seconds than B in all three cases. A general explanation that B wins by removing excessive A idleness is unsupported here. Travelling patients cannot instantaneously fill idle rooms. |
| M3: DAG scheduling interaction | Step-order changes and timestamp identities directly observed; causal contribution not separately isolated | Sequential order cannot change. Partial and independent workflows change both step and room choice. Terminal E timing and the READY/start decomposition explain the partial tradeoff descriptively and arithmetically. |
| M4: service duration heterogeneity | ETA weighting observed; profile association supported; pure heterogeneity effect not isolated | Expected durations change from 300 s each to 300/600/420/900/240 s. Total expected work rises from 1,500 to 2,460 s/visit, changing offered load by 64%. Exploratory paired profile interactions therefore describe a whole profile change, not an isolated variability effect. |
| M5: tail waiting and makespan | Completion distributions and denominator identity directly observed | Mean LOS and the maximum completion time can move oppositely. In the independent/heterogeneous case the P95 completion time already shifts later; the last-five gap does not expand. An explanation confined to one final outlier is unsupported. |

### Q4. Is there sufficient evidence to change production pre-arrival accounting?

**No.** A retains advantages across all sequential and short-delay LOS cells in this scope and nearly all READY-to-service cells, while B has substantial conditional LOS gains. No single outcome or synthetic subset establishes a production-wide benefit. The result also exposes competing priorities: intermediate readiness delays, mean completion, tail waiting and total batch drain time are not interchangeable. This analysis neither proposes nor evaluates a third policy.

### Q5. What is needed before considering a production change?

Calibrated arrival and service distributions; realistic room-dependent travel and scanner delays; staffing/outage/no-show/cancellation/priority handling; independent workloads and validation seeds; prespecified patient-level practical or clinical thresholds and outcome tradeoffs; explicit safety and fairness checks across arrival cohorts; and an appropriately governed prospective evaluation. Mechanism-isolating interventions would be needed to quantify how much of the effect arises from room commitment concentration versus DAG step ordering. No such additional experiment was run here.

## Validation and reproducibility

Final independent verification passed for 1,080 existing runs, 540 pairs, 5,076,000 recorded events and 540,000 decisions. All 711 statistical rows, 72 adjusted primary p-values, representative choices, timeline ordering and chart-source tables were checked. All 7 analysis tests passed, with no failures, errors or skips. All 5,660 protected files remain byte-identical. New simulation runs and benchmark executions: zero.

Detailed evidence: [validation-results.json](validation-results.json), [analysis-tests.json](analysis-tests.json), [integrity-after.json](integrity-after.json), [reproducibility.json](reproducibility.json). Exact commands and source artifact paths: [README.md](README.md). Figure source datasets: [chart-data.json](chart-data.json). All figures are available in PNG, SVG and PDF in [charts/](charts/).
