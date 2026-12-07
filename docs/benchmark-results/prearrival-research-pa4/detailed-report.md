# PA-4 detailed research report

## Research questions and prior evidence

The question is whether A/B effects and PA-3 mechanism patterns are stable as deterministic arrivals change from 10 to 30 to 60 seconds. PA-1 supplied the reused High data; PA-2 supplied paired statistical methods; PA-3 established recorded concentration, step-order and tail associations without independent causal mechanism attribution. This extension does not introduce a policy.

## Design and audit

Two unchanged policies × three intervals × three workflows × two profiles × three delays × 30 paired seeds = 3,240 runs. Exactly 2,160 are new and 1,080 are historical references. There are 100 visits, five steps each and ten rooms (two/service). S1=30–60s, S2=120–300s and S3=300–900s are room-independent assignment-to-check-in delays. Patients arrive at (index−1)×interval. No stochastic arrivals or room-distance model is introduced.

See audit-and-change-impact.md and experiment-config.json. The optional research wrapper uses the historical generator unchanged, changes only arrival timestamps for non-default intervals, and refreshes derived IDs/fingerprints. At 10 seconds its underlying input exactly matches all 540 archived fixtures. Its added arrivalIntervalSeconds metadata is explicit. The simulator, RNG, selector, benchmark generator and existing policy code remain byte-for-byte unchanged. No historical simulation was rerun. The four preflight simulations are retained as part of the 2,160 new runs.

The RNG has independent named streams based on seed and patient/service identity; actual service durations are rounded uniform samples in 0.8–1.2×expected duration, delay draws are rounded to milliseconds. These are all sampled before simulation. Exact cross-interval common-random-number parity is verified for every identity. Across different profiles the same uniform draw is scaled to different duration bounds; parity does not imply identical service durations across profiles. Event-order changes cannot alter the samples.

The new runner has unique interval-prefixed run identifiers, atomic compressed trace writes, source/configuration hash locks and missing-only resume. Inputs and complete event/decision traces are retained. A saved result is reused only under the same configuration and implementation lock; corruption or incompatible metadata fails verification. Historical paths and source experiment are explicit in the integrated index.

## Metric definitions

PhysicalWait=SERVICE_START−QUEUE_ENTER; queue entry equals check-in in this model and is independently verified. READY-to-service=SERVICE_START−READY. LOS=VISIT_COMPLETE−VISIT_ARRIVAL. P95 uses nearest rank ceil(.95n)−1, with n=500 service waits or n=100 patient durations/completion timestamps. P95 patient LOS and P95 physical wait measure different populations and must not be substituted for each other.

Throughput=100×3600/makespanSeconds, where makespan is last completion minus first arrival. This is not arrivals/hour or a fixed observation window. Utilization is total busy room-seconds/(10×makespan)×100. Room-specific busy fractions are retained in results/run-metrics.json. Total idle is 10×makespan−total busy work. Both throughput and utilization share the run-length denominator; neither independently confirms a makespan finding.

Pre-arrival concentration is the full-window time average of the mean absolute outstanding pre-arrival count difference across five compatible room pairs. Physical queue imbalance substitutes checked-in queue counts. Cumulative assignment-count gap is different and separately reported. Same-state selected-step and selected-room disagreement compare both selectors against one recorded state, using recorded alternate choices checked by independent candidate reconstruction. Room-only disagreement holds the chosen step fixed; raw room disagreement includes decisions choosing different services.

The existing maxPhysicalQueueLength metric is the global queue size snapshot after routing and before service starts. It is independently reconstructed at first start of each batch; it is not PA-3’s positive-duration per-room peak. Idle-with-commitments counts idle room-seconds with outstanding pre-arrival patients. Own-room queued idle is zero. A queued compatible sibling does not prove immediate feasibility because assignments bind.

For every patient, first assignment equals arrival and each subsequent assignment equals previous service completion. Nonoverlapping pre-arrival + queue + service times sum to LOS. All matched pairs have fixed service and travel samples, so ΔmeanLOS=5×ΔmeanPhysicalWait still holds at every arrival interval. Arrival-intensity contrasts inherit the identity; these two endpoints are not independent evidence.

## Statistical methods

Paired seed is the replication unit. Each cell has n=30, Δ=B−A. Report mean A/B, paired mean Δ, SD(Δ), relative Δ/A, paired t statistic and p-value, win/tie/loss counts, standardized paired effect, and CI=meanΔ±2.045229642132753×SD(Δ)/√30. Patient or decision counts are not degrees of freedom.

Five prespecified primary Holm families contain all 54 cells separately for mean physical wait, P95 physical wait, mean LOS, P95 patient LOS and mean READY-to-service. This differs from PA-2’s 18-cell families. Historical raw p-values remain comparable under identical endpoints, but adjusted results are not interchangeable. Ordinary 95% intervals are not Holm-adjusted or simultaneous. Secondary tests are exploratory and unadjusted.

For each seed and base workflow/profile/delay, form δ10, δ30, δ60 from B−A. Interaction contrasts are δ30−δ10, δ60−δ10 and δ60−δ30. Their intervals use the SD of these within-seed differences, not sums of independent-arm variances. Per primary metric, 18 base cells×3 contrasts form an explicitly exploratory Holm family of 54. There is no additional cross-metric family. A confidence interval crossing zero is uncertainty, not proof of no interaction.

Practical sensitivity was frozen before new outcomes at 1/5/10% of the A cell mean and 30/60/300 seconds for primary duration endpoints. Mean-small and entire-CI-contained-within-margin are separate descriptive flags. None is a clinically validated threshold or a confirmatory equivalence test. The denominator A is a cell estimate, so percentage flags are illustrative rather than ratio-based equivalence inference.

## Primary statistical results

| Arrival interval | Mean physical wait | P95 physical wait | Mean LOS | P95 patient LOS | READY→start |
|---|---|---|---|---|---|
| 10s | 13/5/0 | 10/2/6 | 13/5/0 | 15/2/1 | 17/1/0 |
| 30s | 18/0/0 | 7/0/11 | 18/0/0 | 18/0/0 | 18/0/0 |
| 60s | 18/0/0 | 10/0/8 | 18/0/0 | 16/0/2 | 18/0/0 |

All numeric results and unadjusted/adjusted values are in results/aggregated-metrics.json, results/holm-primary.json and CSV companions.

| Cell | 10s mean LOS Δ [CI], min | 30s mean LOS Δ [CI], min | 60s mean LOS Δ [CI], min |
|---|---|---|---|
| INDEPENDENT / HOMOGENEOUS / S1 | +3.56 [+3.28, +3.83] | +3.62 [+3.37, +3.88] | +2.47 [+2.03, +2.91] |
| INDEPENDENT / HOMOGENEOUS / S2 | +2.15 [+1.59, +2.72] | +15.28 [+14.36, +16.20] | +15.57 [+14.68, +16.45] |
| INDEPENDENT / HOMOGENEOUS / S3 | +4.55 [+2.86, +6.25] | +22.84 [+21.50, +24.18] | +32.28 [+31.01, +33.54] |
| INDEPENDENT / HETEROGENEOUS / S1 | +5.10 [+4.18, +6.01] | +5.22 [+4.18, +6.26] | +3.74 [+2.87, +4.61] |
| INDEPENDENT / HETEROGENEOUS / S2 | -2.24 [-3.68, -0.81] | +23.88 [+21.79, +25.98] | +25.10 [+23.17, +27.03] |
| INDEPENDENT / HETEROGENEOUS / S3 | -16.83 [-19.26, -14.39] | +35.48 [+33.50, +37.45] | +53.42 [+50.43, +56.41] |
| SEQUENTIAL / HOMOGENEOUS / S1 | +3.84 [+3.49, +4.20] | +3.88 [+3.41, +4.34] | +3.75 [+3.41, +4.09] |
| SEQUENTIAL / HOMOGENEOUS / S2 | +7.60 [+7.05, +8.14] | +6.46 [+6.04, +6.88] | +6.69 [+6.20, +7.18] |
| SEQUENTIAL / HOMOGENEOUS / S3 | +19.53 [+18.56, +20.50] | +17.03 [+16.20, +17.85] | +17.56 [+16.71, +18.41] |
| SEQUENTIAL / HETEROGENEOUS / S1 | +3.17 [+2.58, +3.77] | +2.98 [+2.16, +3.80] | +2.46 [+1.67, +3.25] |
| SEQUENTIAL / HETEROGENEOUS / S2 | +4.22 [+3.48, +4.96] | +3.99 [+3.26, +4.72] | +3.94 [+3.23, +4.65] |
| SEQUENTIAL / HETEROGENEOUS / S3 | +8.13 [+6.99, +9.28] | +8.77 [+7.41, +10.13] | +8.70 [+7.55, +9.86] |
| PARTIAL / HOMOGENEOUS / S1 | +1.22 [+0.04, +2.40] | +3.24 [+2.42, +4.07] | +2.30 [+1.60, +3.00] |
| PARTIAL / HOMOGENEOUS / S2 | -22.65 [-24.80, -20.49] | +12.46 [+11.18, +13.74] | +11.85 [+10.91, +12.80] |
| PARTIAL / HOMOGENEOUS / S3 | -35.92 [-40.42, -31.43] | +8.61 [+5.90, +11.32] | +30.10 [+28.30, +31.90] |
| PARTIAL / HETEROGENEOUS / S1 | +2.82 [+1.65, +3.98] | +3.61 [+2.50, +4.72] | +3.36 [+2.52, +4.19] |
| PARTIAL / HETEROGENEOUS / S2 | -5.56 [-6.85, -4.27] | +9.83 [+8.66, +11.00] | +13.90 [+12.67, +15.13] |
| PARTIAL / HETEROGENEOUS / S3 | +2.32 [+0.51, +4.13] | +12.51 [+10.80, +14.23] | +29.81 [+27.78, +31.84] |

## Workload interaction contrasts

| Cell | δ30−δ10 mean LOS [CI], min | δ60−δ10 mean LOS [CI], min | δ60−δ30 mean LOS [CI], min |
|---|---|---|---|
| INDEPENDENT / HOMOGENEOUS / S1 | +0.07 [-0.27, +0.40]; q=1 | -1.09 [-1.58, -0.60]; q=0.00293 | -1.16 [-1.67, -0.64]; q=0.00243 |
| INDEPENDENT / HOMOGENEOUS / S2 | +13.12 [+12.00, +14.25]; q=6.64e-19 | +13.41 [+12.50, +14.33]; q=1.24e-21 | +0.29 [-0.89, +1.46]; q=1 |
| INDEPENDENT / HOMOGENEOUS / S3 | +18.29 [+16.42, +20.16]; q=7.22e-17 | +27.72 [+25.71, +29.74]; q=6.8e-21 | +9.44 [+8.21, +10.66]; q=3.83e-14 |
| INDEPENDENT / HETEROGENEOUS / S1 | +0.13 [-1.27, +1.53]; q=1 | -1.35 [-2.48, -0.23]; q=0.516 | -1.48 [-2.86, -0.10]; q=0.91 |
| INDEPENDENT / HETEROGENEOUS / S2 | +26.12 [+23.24, +29.01]; q=5.3e-16 | +27.34 [+24.63, +30.06]; q=3.33e-17 | +1.22 [-1.13, +3.57]; q=1 |
| INDEPENDENT / HETEROGENEOUS / S3 | +52.30 [+49.25, +55.36]; q=1.43e-23 | +70.25 [+66.50, +74.00]; q=1.16e-24 | +17.94 [+14.31, +21.57]; q=1.84e-09 |
| SEQUENTIAL / HOMOGENEOUS / S1 | +0.03 [-0.62, +0.69]; q=1 | -0.09 [-0.51, +0.33]; q=1 | -0.12 [-0.64, +0.39]; q=1 |
| SEQUENTIAL / HOMOGENEOUS / S2 | -1.14 [-1.67, -0.60]; q=0.00523 | -0.90 [-1.56, -0.25]; q=0.238 | +0.23 [-0.20, +0.67]; q=1 |
| SEQUENTIAL / HOMOGENEOUS / S3 | -2.50 [-3.88, -1.12]; q=0.0262 | -1.97 [-3.46, -0.47]; q=0.314 | +0.53 [-0.54, +1.60]; q=1 |
| SEQUENTIAL / HETEROGENEOUS / S1 | -0.19 [-1.08, +0.69]; q=1 | -0.71 [-1.50, +0.08]; q=1 | -0.52 [-1.50, +0.47]; q=1 |
| SEQUENTIAL / HETEROGENEOUS / S2 | -0.23 [-1.12, +0.67]; q=1 | -0.28 [-1.42, +0.86]; q=1 | -0.05 [-0.98, +0.87]; q=1 |
| SEQUENTIAL / HETEROGENEOUS / S3 | +0.63 [-1.09, +2.36]; q=1 | +0.57 [-1.11, +2.25]; q=1 | -0.06 [-1.78, +1.65]; q=1 |
| PARTIAL / HOMOGENEOUS / S1 | +2.02 [+0.66, +3.38]; q=0.142 | +1.08 [-0.53, +2.69]; q=1 | -0.94 [-2.04, +0.15]; q=1 |
| PARTIAL / HOMOGENEOUS / S2 | +35.10 [+32.54, +37.67]; q=7.37e-21 | +34.50 [+32.10, +36.90]; q=1.91e-21 | -0.60 [-2.24, +1.04]; q=1 |
| PARTIAL / HOMOGENEOUS / S3 | +44.54 [+39.81, +49.26]; q=1.84e-16 | +66.02 [+61.33, +70.72]; q=3.65e-21 | +21.49 [+18.49, +24.48]; q=2.2e-13 |
| PARTIAL / HETEROGENEOUS / S1 | +0.79 [-0.74, +2.32]; q=1 | +0.54 [-0.81, +1.88]; q=1 | -0.25 [-1.54, +1.03]; q=1 |
| PARTIAL / HETEROGENEOUS / S2 | +15.39 [+13.69, +17.09]; q=5.13e-16 | +19.46 [+17.77, +21.15]; q=8.22e-19 | +4.07 [+2.34, +5.81]; q=0.00148 |
| PARTIAL / HETEROGENEOUS / S3 | +10.19 [+8.02, +12.37]; q=5.95e-09 | +27.49 [+25.27, +29.71]; q=1.24e-19 | +17.29 [+14.93, +19.66]; q=1.36e-13 |
| Metric | Interval | Mean within ±1% / ±5% / ±10% | Entire 95% CI within ±1% / ±5% / ±10% |
|---|---:|---|---|
| physicalWaitSeconds | 10s | 5 / 14 / 15 of 18 | 1 / 14 / 15 of 18 |
| physicalWaitSeconds | 30s | 2 / 11 / 15 of 18 | 0 / 10 / 14 of 18 |
| physicalWaitSeconds | 60s | 1 / 9 / 13 of 18 | 0 / 9 / 12 of 18 |
| p95PhysicalWaitSeconds | 10s | 5 / 10 / 13 of 18 | 4 / 9 / 12 of 18 |
| p95PhysicalWaitSeconds | 30s | 9 / 13 / 14 of 18 | 4 / 12 / 13 of 18 |
| p95PhysicalWaitSeconds | 60s | 7 / 12 / 15 of 18 | 3 / 12 / 15 of 18 |
| losSeconds | 10s | 6 / 15 / 17 of 18 | 5 / 15 / 16 of 18 |
| losSeconds | 30s | 3 / 12 / 17 of 18 | 1 / 12 / 17 of 18 |
| losSeconds | 60s | 3 / 9 / 13 of 18 | 1 / 9 / 13 of 18 |
| p95LosSeconds | 10s | 6 / 11 / 16 of 18 | 4 / 11 / 16 of 18 |
| p95LosSeconds | 30s | 4 / 14 / 16 of 18 | 4 / 13 / 16 of 18 |
| p95LosSeconds | 60s | 5 / 13 / 14 of 18 | 4 / 12 / 14 of 18 |
| readyToServiceSeconds | 10s | 3 / 11 / 15 of 18 | 0 / 11 / 14 of 18 |
| readyToServiceSeconds | 30s | 2 / 9 / 13 of 18 | 0 / 9 / 13 of 18 |
| readyToServiceSeconds | 60s | 3 / 9 / 13 of 18 | 1 / 9 / 13 of 18 |

## Actual workload and congestion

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

Offered load is a demand/capacity ratio, not utilization clipped to one. Aggregate homogeneous offered loads are 15,5,2.5; heterogeneous are 24.6,8.2,4.1. Per-service bottleneck homogeneous loads are 15,5,2.5 and heterogeneous D loads 45,15,7.5. Realized work ratios use the sampled service total rather than expected durations and are also saved. These finite experiments eventually drain; offered overload during the arrival period does not imply every room stays busy. Read observed queue and room-busy data alongside the load ratios.

## Mechanism sensitivity across all 54 cells

| Cell | Interval | B higher commitment seeds | B higher queue-imbalance seeds | Same-state step disagreement A/B % | Mean B lower & tail B higher seeds |
|---|---:|---:|---|---:|
| INDEPENDENT / HOMOGENEOUS / S1 | 10s | 30/30 | 30/30 | 34.10/24.30 | 0/30 |
| INDEPENDENT / HOMOGENEOUS / S2 | 10s | 30/30 | 30/30 | 47.06/31.01 | 2/30 |
| INDEPENDENT / HOMOGENEOUS / S3 | 10s | 30/30 | 30/30 | 48.21/34.83 | 6/30 |
| INDEPENDENT / HETEROGENEOUS / S1 | 10s | 30/30 | 29/30 | 24.99/17.35 | 0/30 |
| INDEPENDENT / HETEROGENEOUS / S2 | 10s | 30/30 | 30/30 | 34.98/16.74 | 22/30 |
| INDEPENDENT / HETEROGENEOUS / S3 | 10s | 30/30 | 30/30 | 36.77/19.90 | 30/30 |
| SEQUENTIAL / HOMOGENEOUS / S1 | 10s | 30/30 | 26/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S2 | 10s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S3 | 10s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S1 | 10s | 30/30 | 27/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S2 | 10s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S3 | 10s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| PARTIAL / HOMOGENEOUS / S1 | 10s | 30/30 | 28/30 | 6.79/7.81 | 0/30 |
| PARTIAL / HOMOGENEOUS / S2 | 10s | 30/30 | 30/30 | 9.63/7.73 | 0/30 |
| PARTIAL / HOMOGENEOUS / S3 | 10s | 30/30 | 30/30 | 9.81/13.24 | 0/30 |
| PARTIAL / HETEROGENEOUS / S1 | 10s | 30/30 | 26/30 | 9.32/7.01 | 5/30 |
| PARTIAL / HETEROGENEOUS / S2 | 10s | 30/30 | 30/30 | 9.35/8.42 | 29/30 |
| PARTIAL / HETEROGENEOUS / S3 | 10s | 30/30 | 30/30 | 8.90/10.01 | 10/30 |
| INDEPENDENT / HOMOGENEOUS / S1 | 30s | 30/30 | 30/30 | 29.17/23.30 | 0/30 |
| INDEPENDENT / HOMOGENEOUS / S2 | 30s | 30/30 | 30/30 | 46.05/33.66 | 0/30 |
| INDEPENDENT / HOMOGENEOUS / S3 | 30s | 30/30 | 30/30 | 47.11/34.61 | 0/30 |
| INDEPENDENT / HETEROGENEOUS / S1 | 30s | 30/30 | 29/30 | 19.82/15.67 | 1/30 |
| INDEPENDENT / HETEROGENEOUS / S2 | 30s | 30/30 | 30/30 | 34.27/22.64 | 0/30 |
| INDEPENDENT / HETEROGENEOUS / S3 | 30s | 30/30 | 30/30 | 35.80/18.95 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S1 | 30s | 30/30 | 29/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S2 | 30s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S3 | 30s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S1 | 30s | 30/30 | 24/30 | 0.00/0.00 | 1/30 |
| SEQUENTIAL / HETEROGENEOUS / S2 | 30s | 30/30 | 29/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S3 | 30s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| PARTIAL / HOMOGENEOUS / S1 | 30s | 30/30 | 29/30 | 8.86/5.45 | 0/30 |
| PARTIAL / HOMOGENEOUS / S2 | 30s | 30/30 | 30/30 | 8.95/8.43 | 0/30 |
| PARTIAL / HOMOGENEOUS / S3 | 30s | 30/30 | 30/30 | 9.51/8.89 | 4/30 |
| PARTIAL / HETEROGENEOUS / S1 | 30s | 30/30 | 26/30 | 5.97/3.87 | 2/30 |
| PARTIAL / HETEROGENEOUS / S2 | 30s | 30/30 | 30/30 | 8.58/6.92 | 0/30 |
| PARTIAL / HETEROGENEOUS / S3 | 30s | 30/30 | 30/30 | 8.93/8.98 | 0/30 |
| INDEPENDENT / HOMOGENEOUS / S1 | 60s | 30/30 | 30/30 | 23.19/20.03 | 0/30 |
| INDEPENDENT / HOMOGENEOUS / S2 | 60s | 30/30 | 30/30 | 43.95/35.15 | 0/30 |
| INDEPENDENT / HOMOGENEOUS / S3 | 60s | 30/30 | 30/30 | 46.97/40.20 | 0/30 |
| INDEPENDENT / HETEROGENEOUS / S1 | 60s | 30/30 | 29/30 | 11.97/10.52 | 1/30 |
| INDEPENDENT / HETEROGENEOUS / S2 | 60s | 30/30 | 30/30 | 30.21/22.81 | 0/30 |
| INDEPENDENT / HETEROGENEOUS / S3 | 60s | 30/30 | 30/30 | 35.11/26.69 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S1 | 60s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S2 | 60s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HOMOGENEOUS / S3 | 60s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S1 | 60s | 30/30 | 23/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S2 | 60s | 30/30 | 29/30 | 0.00/0.00 | 0/30 |
| SEQUENTIAL / HETEROGENEOUS / S3 | 60s | 30/30 | 30/30 | 0.00/0.00 | 0/30 |
| PARTIAL / HOMOGENEOUS / S1 | 60s | 30/30 | 30/30 | 1.86/1.49 | 0/30 |
| PARTIAL / HOMOGENEOUS / S2 | 60s | 30/30 | 30/30 | 9.29/8.09 | 0/30 |
| PARTIAL / HOMOGENEOUS / S3 | 60s | 30/30 | 30/30 | 10.02/10.09 | 0/30 |
| PARTIAL / HETEROGENEOUS / S1 | 60s | 30/30 | 26/30 | 0.87/0.74 | 0/30 |
| PARTIAL / HETEROGENEOUS / S2 | 60s | 30/30 | 30/30 | 6.64/5.31 | 0/30 |
| PARTIAL / HETEROGENEOUS / S3 | 60s | 30/30 | 30/30 | 8.01/6.79 | 0/30 |

M1 uses commitment sign consistency; M2 uses queue imbalance and within-cell paired-delta correlations with waiting; M3 uses deterministic same-state step disagreement; M4 compares full-window and commitment-related idle room-seconds; M5 compares mean and tail patient outcomes. Full values and correlations are in results/mechanism-sensitivity.json and aggregated-metrics.json. A correlation change is descriptive and does not isolate a scheduling pathway. No causal mediation percentage is reported.

## Three contrasting scenarios

| Scenario | Interval | Mean LOS Δ min | P95 physical wait Δ min | P95 patient LOS Δ min | Makespan Δ min |
|---|---:|---:|---:|---:|---:|
| SEQUENTIAL / HOMOGENEOUS / S3 | 10s | +19.53 | +8.84 | +37.94 | +47.58 |
| SEQUENTIAL / HOMOGENEOUS / S3 | 30s | +17.03 | +0.40 | +26.01 | +26.32 |
| SEQUENTIAL / HOMOGENEOUS / S3 | 60s | +17.56 | +1.92 | +25.89 | +25.52 |
| PARTIAL / HOMOGENEOUS / S3 | 10s | -35.92 | +36.53 | -25.00 | -25.99 |
| PARTIAL / HOMOGENEOUS / S3 | 30s | +8.61 | +2.04 | +16.82 | +13.64 |
| PARTIAL / HOMOGENEOUS / S3 | 60s | +30.10 | +4.09 | +38.56 | +33.85 |
| INDEPENDENT / HETEROGENEOUS / S3 | 10s | -16.83 | -50.57 | +52.67 | +46.63 |
| INDEPENDENT / HETEROGENEOUS / S3 | 30s | +35.48 | +41.66 | +52.71 | +41.18 |
| INDEPENDENT / HETEROGENEOUS / S3 | 60s | +53.42 | +60.76 | +43.86 | +40.29 |

For independent workflows, the service-E fields retained in the machine-readable supplementary metrics refer to E specifically; E is not a unique terminal merge. For partial/sequential workflows it is the unique sink. Service-D first-start timing and the patient completion P95 are retained to distinguish slow-service scheduling from mean patient outcomes.

## Independent verification

Independent verifier reconstructs all visits, steps, READY transitions, active assignments, QR/check-in, FIFO queues, busy rooms, completions and selector choices from uncapped raw event arrays. It checks samples and compatibility against original inputs, ordering at equal times, and source/input fingerprints. Primary metrics are recomputed independently of the analysis metric implementation, which uses completed-step rows. When caches are reused, their trace and input SHA-256 values must match; caches contain the prior independent reconstruction results.

Paired intervals and interaction contrasts are recomputed from run-level values. P-values are checked using transformed Student-t tail quadrature instead of the incomplete-beta implementation; Holm is independently sorted and recomputed. Chart data are exact copies of their source tables and figures are visually inspected. Validation files record all counts and gates. No historical benchmark rerun is needed: all default inputs and existing execution source hashes match.

## Limitations and production implications

The seeds are repeatedly explored discovery data. Only deterministic finite arrivals are tested; there is no calibrated clinical arrival process, staffing variation or clinical priority model. All nominal offered-load ratios exceed one, and endogenous step timing prevents interpreting a pooled profile mean as an isolated mechanism. Heterogeneous duration changes both dispersion and 64% total expected work. Throughput/utilization depend on a drain-sensitive observation window. Practical cutoffs are illustrative. Arrival interval is controlled within this simulator, but external clinical causality and independent mechanism effects are not established.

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

## Future work

Use fresh holdout seeds; extend intervals through capacity thresholds; include realistic arrivals and room availability after calibration. Use fixed READY-step priority crossed with accounting for mechanism isolation, with compatibility masks and unchanged lifecycle constraints. Add workload-matched duration profiles to separate heterogeneity from total demand. No new policy or production change is implemented in PA-4.

## Multimetric practical sensitivity

At the illustrative ±5% margin, all five primary mean differences are within the margin in 10s: 8/18 cells, 30s: 9/18 cells, 60s: 9/18 cells. Requiring all five marginal 95% intervals to be contained gives 10s: 7/18, 30s: 8/18, 60s: 9/18. This is an illustrative screen, not clinical equivalence.

The complete 1/5/10% screen is in results/practical-similarity.json. Absolute 30/60/300-second screens remain in aggregated-metrics.json. A statistically supported difference can also be small under an illustrative margin; a small point estimate with a wide interval remains uncertain.
