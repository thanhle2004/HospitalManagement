# PA-4 executive summary

Research-only workload sensitivity study: 2,160 new Medium/Low runs plus 1,080 unchanged historical High runs; 1,620 paired comparisons across 54 cells. Only deterministic arrival spacing changes. Both policy implementations, actual service samples, check-in delay samples, DAGs and lifecycle semantics remain fixed. The 30 seeds were used previously and are not untouched validation data.

All deltas are B−A. Positive waiting/LOS deltas favor A. Primary results use five separate Holm families of 54 cells; intervals shown are ordinary paired 95% intervals, not simultaneous intervals.

## Main conclusions

**Q1. Concentration at 30s and 60s.** 30s: B has higher mean pre-arrival imbalance in 18/18 cells; 18/18 have at least 24/30 seed differences in that direction; 60s: B has higher mean pre-arrival imbalance in 18/18 cells; 18/18 have at least 24/30 seed differences in that direction.

**Q2. LOS differences.** Holm-supported A/B/inconclusive cell counts are 10s: 13/5/0, 30s: 18/0/0, 60s: 18/0/0. Changes differ by workflow/profile/delay; no single arrival-intensity trend summarizes all cells.

**Q3. Partial/Homogeneous/S3.** B no longer outperforms A at 30s or 60s. Mean LOS differences B−A, minutes with paired 95% CI: 10s -35.92 [-40.42, -31.43]; 30s +8.61 [+5.90, +11.32]; 60s +30.10 [+28.30, +31.90]. Holm conclusions: 10s B, 30s A, 60s A.

**Q4. Sequential/Homogeneous/S3.** Mean LOS differences B−A, minutes with paired 95% CI: 10s +19.53 [+18.56, +20.50]; 30s +17.03 [+16.20, +17.85]; 60s +17.56 [+16.71, +18.41]. Holm conclusions: 10s A, 30s A, 60s A.

**Q5. Independent/Heterogeneous/S3.** The original mean-benefit/tail-penalty tradeoff does not persist: at 30s and 60s B worsens both mean and tail LOS. Mean LOS / P95 patient LOS / makespan differences (minutes): 10s: -16.83 / +52.67 / +46.63; 30s: +35.48 / +52.71 / +41.18; 60s: +53.42 / +43.86 / +40.29. These are different estimands; step-level P95 physical wait is reported separately.

**Q6. Reduced, amplified or reversed.** From 10s to 60s, absolute mean LOS policy effects {'weakened': 7, 'strengthened': 6, 'reversed': 5}. These are descriptive changes in point estimates. 9/18 of those within-seed interaction contrasts meet the exploratory 54-contrast Holm criterion. An inconclusive contrast does not establish no interaction.

**Q7. Actual workload.** Arrival rates fall from 360 to 120 to 60 visits/hour. Expected aggregate offered loads are 15→5→2.5 for homogeneous and 24.6→8.2→4.1 for heterogeneous work. Every level remains above nominal aggregate capacity during sustained arrivals; heterogeneous bottleneck D loads are 45→15→7.5. From 10s to 60s, mean full-window physical queue length decreases in 18/18 cells under A and 18/18 under B. The measured queue/utilization table below gives realized conditions. PA-4 tests arrival-intensity sensitivity, not a demonstrated low-utilization regime.

**Q8. Mechanisms.** A has lower commitment imbalance in every one of the 1,620 pairs. Queue-imbalance sign consistency (at least 24/30 seeds) holds in 10s: 18/18 cells, 30s: 18/18 cells, 60s: 17/18 cells. Sequential step disagreement stays zero; independent and partial step divergence persists. Full-window idleness remains tied to makespan, and no own-room queued idle intervals are observed. The focus-case mean/tail tradeoff is not stable across workloads. Correlations do not identify causal mediation.

**Q9. Production.** These reused-seed synthetic results do not justify changing production accounting. Retaining A as the current commitment-aware default is defensible provisionally; this does not establish universal patient-outcome superiority. Workflow-specific mean and tail tradeoffs must remain visible, and any proposed replacement needs independent clinical and operational validation.

**Q10. Next experiment.** Extend arrival spacing far enough to cross service-specific capacity thresholds, using fresh paired seeds and a locked holdout. To isolate mechanism, cross included/excluded commitments with a fixed rule over currently READY steps. Separate service-duration heterogeneity from total work by adding a workload-matched profile. Stage these factors rather than introducing a large underpowered grid.

## Primary evidence counts

A / B / inconclusive; Holm-adjusted across 54 cells per metric.

| Arrival interval | Mean physical wait | P95 physical wait | Mean LOS | P95 patient LOS | READY→start |
|---|---|---|---|---|---|
| 10s | 13/5/0 | 10/2/6 | 13/5/0 | 15/2/1 | 17/1/0 |
| 30s | 18/0/0 | 7/0/11 | 18/0/0 | 18/0/0 | 18/0/0 |
| 60s | 18/0/0 | 10/0/8 | 18/0/0 | 16/0/2 | 18/0/0 |

## Realized workload

Descriptive equal-weight averages across workflow/delay/seed within each profile; these pooled rows are not independent inferential comparisons.

| Profile | Interval | Policy | Mean utilization % | Mean total physical queue | Mean total pre-arrival | Mean drain after last arrival (min) |
|---|---:|---|---:|---:|---:|---:|
| HOMOGENEOUS | 10s | A | 79.62 | 53.74 | 7.31 | 308.36 |
| HOMOGENEOUS | 10s | B | 75.68 | 51.30 | 6.71 | 321.71 |
| HOMOGENEOUS | 30s | A | 80.53 | 45.62 | 7.36 | 268.92 |
| HOMOGENEOUS | 30s | B | 76.67 | 46.64 | 6.80 | 284.11 |
| HOMOGENEOUS | 60s | A | 81.27 | 33.86 | 7.42 | 213.57 |
| HOMOGENEOUS | 60s | B | 77.19 | 36.16 | 6.81 | 230.71 |
| HETEROGENEOUS | 10s | A | 52.29 | 49.32 | 2.99 | 770.07 |
| HETEROGENEOUS | 10s | B | 51.38 | 48.47 | 2.90 | 784.23 |
| HETEROGENEOUS | 30s | A | 52.24 | 46.05 | 2.98 | 737.87 |
| HETEROGENEOUS | 30s | B | 51.35 | 46.74 | 2.90 | 751.64 |
| HETEROGENEOUS | 60s | A | 52.05 | 40.97 | 2.97 | 691.21 |
| HETEROGENEOUS | 60s | B | 51.19 | 42.28 | 2.89 | 704.65 |

## Practical and causal limits

At the illustrative ±5% margin, all five primary mean differences are within the margin in 10s: 8/18 cells, 30s: 9/18 cells, 60s: 9/18 cells. Requiring all five marginal 95% intervals to be contained gives 10s: 7/18, 30s: 8/18, 60s: 9/18. This is an illustrative screen, not clinical equivalence.

Illustrative 1/5/10% and 30/60/300-second thresholds were specified before new outcomes. They are not clinical cutoffs; statistical support is not practical relevance, and CI containment is not a registered equivalence finding. Heterogeneous service work remains 64% greater, and full-drain windows mix startup, processing and drain. Arrival timing is controlled in this model, but the individual scheduling/concentration pathways remain coupled. No production change follows from this study alone.
