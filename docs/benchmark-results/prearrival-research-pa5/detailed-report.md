# PA-5 detailed report

## Design, correction and prior evidence

PA-4 tested 10/30/60s using previously explored seeds, with offered loads above nominal capacity. PA-5 adds only 150/240/450/600s, all three original workflows, two original profiles and S1–S3. The original request’s 24-cell language conflicted with its full matrix and totals. Before any exploratory simulation, the user approved 72 cells and 72-cell Holm families. The correction is explicit in experiment-config.json and preregistration.md.

There are 18 workflow/profile/delay base configurations per interval, 72 cells. Each stage uses paired A/B seeds across every new interval. Exploratory seeds number 10; holdout seeds number 30, disjoint from discovery, historical and identifiable other research sets. Validation seed and 48 fixture runs are excluded. Historical data serve only cross-cohort descriptive context; no historical-to-new paired contrast is calculated.

## Infrastructure and seed/RNG audit

The new pa5-runner.ts orchestrates the unchanged PA-4 arrival-input wrapper and original simulate/selector. No existing source file is edited. Four workers partition pair identities deterministically; each simulation has independent materialized state. Stable input fingerprints, explicit interval/policy/stage/configuration hash, atomic complete traces and missing-only reuse guard provenance.

SeededRng creates named streams keyed by seed and patient/service identity. Actual service duration samples and check-in delay samples are generated before events; changing arrival spacing or event order cannot shift sample consumption. Input tests compare all four intervals, both stage verifiers check exact A/B and cross-interval parity, and distinct sample vectors are checked across seeds. The seed-history audit covers identifiable source/configuration/registry metadata and a full reserved-integer text search; it does not claim knowledge of inaccessible external registries.

## Preregistration and lock

preregistration.md was written before exploratory simulation. After all 1,440 exploratory runs and independent validation, locked-analysis-plan.md and lock-manifest.json freeze policies, factors, seeds, outcomes, practical margins and inference methods. The lock records zero holdout inputs/outcomes at creation. Every holdout worker checks all locked hashes before generating inputs. No outcome-based selection or stopping is permitted. Scientific defects must halt or explicitly amend the study rather than retain a false confirmatory label.

## Metrics and capacity definitions

Physical waiting is SERVICE_START−QUEUE_ENTER; READY waiting is SERVICE_START−READY; LOS is VISIT_COMPLETE−VISIT_ARRIVAL. P95 patient LOS uses 100 durations; P95 physical waiting uses 500 service episodes; nearest rank ceil(.95n)−1. Completion P95 uses absolute timestamps from first arrival, not patient durations.

Queue occupancy P95 is the smallest global physical-queue count whose cumulative positive-duration occupancy covers at least 95% of the full first-arrival-to-final-completion window, including zero occupancy. It is independently checked using completed-step [check-in,start) intervals against event-state integration. Maximum queue length retains the simulator’s pre-start global snapshot definition, which includes instantaneous batch queues and differs from a positive-duration peak.

Commitment imbalance is the time-weighted mean absolute difference in pre-arrival counts across the five compatible room pairs. Physical queue imbalance substitutes checked-in queue counts. These are different from cumulative assignment-count gaps or total outstanding patient counts. Same-state step/room disagreement re-evaluates both selectors on one recorded state; it does not create alternative downstream outcomes. Sequential step divergence must be zero.

Nominal service load = expected service seconds/(compatible rooms×arrival spacing). Each service has two rooms. Homogeneous service loads are 1, .625, 1/3, .25. Heterogeneous D loads are 3, 1.875, 1, .75. At 450s only D is at its nominal boundary; at 600s every service is below nominal capacity. The supplied 900-second D duration and other expected durations remain unchanged.

Room busy fraction = recorded busy time/window. Service utilization divides summed compatible busy times by two×window. Finite-run average utilization is not nominal offered load. Drain is last completion minus final arrival; makespan is last completion minus first arrival. Throughput=100×3600/makespan seconds. Total idle room-seconds=10×makespan−total service work. Positive-duration own-room queued idleness is checked; sibling queues do not establish feasible reassignment.

Every patient has one active assignment, with no overlapping assignment-to-completion intervals. Arrival→first assignment and previous completion→next assignment gaps are zero. LOS equals total sampled pre-arrival delay + physical wait + service. Consequently paired ΔmeanLOS=5×Δmean physical wait. READY deferral can overlap other services and cannot be added to this decomposition. This explains arithmetic components, not independent causal mediation.

## Statistical plan

The paired run/seed is the replication unit. All duration deltas are B−A. Report mean A/B, paired mean difference, sample SD, relative difference where A≠0, ordinary paired t 95% CI, paired p and seed win/tie/loss. Exploratory n=10 uses df=9; holdout n=30 uses df=29. No patient-level pseudoreplication.

Five separate Holm families, each containing all 72 cells, are applied independently within each stage. Holdout alone supplies confirmatory inference. Ordinary confidence intervals are not adjusted or simultaneous. Secondary measures and mechanism associations remain exploratory. Four within-seed contrasts (240−150,450−240,600−450,600−150) create a separate exploratory 72-contrast family for each primary metric/stage. Historical cohorts are never paired to fresh seeds.

Prespecified sensitivity margins are ±1/5/10% of the A cell mean and ±30/60/300 seconds. Point-estimate smallness and whole marginal-CI containment are separate flags. At zero A mean, relative screens are unavailable; absolute screens remain meaningful. No equivalence test was preregistered, so nonsignificance or margin containment is not called clinical equivalence. Pooled 40-seed estimates are descriptive only and have no confirmatory p-values.

## Exploratory findings

See exploratory/executive-summary.md for all 72 mean-LOS rows and capacity summaries. All scenarios proceeded to holdout; no tuning or exclusions followed discovery.

## Confirmatory findings

| Interval | Mean LOS A/B/? | P95 LOS A/B/? | Mean physical wait A/B/? | P95 physical wait A/B/? | READY A/B/? |
|---|---|---|---|---|---|
| 150s | 18/0/0 | 16/0/2 | 18/0/0 | 13/0/5 | 18/0/0 |
| 240s | 18/0/0 | 15/0/3 | 18/0/0 | 12/0/6 | 18/0/0 |
| 450s | 14/0/4 | 11/0/7 | 14/0/4 | 9/0/9 | 15/0/3 |
| 600s | 15/0/3 | 10/0/8 | 15/0/3 | 9/0/9 | 15/0/3 |
| Nominal regime | Profile / intervals | Mean LOS A/B/? |
|---|---|---|
| over | Heterogeneous 150/240s | 18/0/0 |
| boundary | Homogeneous 150s; heterogeneous 450s | 17/0/1 |
| under | Homogeneous 240/450/600s; heterogeneous 600s | 30/0/6 |

See confirmatory/executive-summary.md for all 72 LOS estimates, ordinary paired intervals, adjusted p-values and measured capacity summaries. Machine-readable tables retain every metric and all 72 cells.

## Capacity transitions and workload sensitivity

The complete service-specific offered-load and measured-utilization tables are in results/nominal-capacity.json and results/service-specific-metrics.json; per-room fractions and per-run queue histograms are retained. Use actual queues and busy fractions to describe transient congestion, even when nominal load falls below one. No universal threshold is inferred between the four sampled intervals.

## Holdout consistency and practical effects

**Q1. Commitment concentration below nominal capacity.** A has lower mean pre-arrival imbalance in 30/36 nominally under-capacity cells; 25 have at least 24/30 positive seed differences. There are 6 tied cell means and 0 favoring B. These secondary comparisons are descriptive, not a universal nonzero benefit.

**Q2. LOS convergence.** Mean-LOS intervals fully within the illustrative ±5%-of-A margin: 150s 6/18 cells, 240s 7/18 cells, 450s 13/18 cells, 600s 16/18 cells. This quantifies practical smallness without interpreting nonsignificance as equivalence. Queue and policy effects need not decrease monotonically.

**Q3. Near-capacity advantage.** At the profile-specific nominal boundaries (homogeneous 150s, heterogeneous 450s), holdout mean-LOS A/B/inconclusive counts are 17/0/1 across 18 cells. 14 cells have both Holm support for A and a mean effect exceeding the illustrative 5% threshold. This threshold is not clinically validated. In 14 cells, the entire ordinary 95% interval exceeds that illustrative margin.

**Q4. B below capacity.** B has Holm-supported lower mean LOS in 0/36 nominally under-capacity cells. Other primary metrics are reported separately; a benefit on one endpoint does not establish overall superiority. Under-capacity Holm-supported B counts for the other primary endpoints: p95LosSeconds 0, physicalWaitSeconds 0, p95PhysicalWaitSeconds 0, readyToServiceSeconds 0.

**Q5. Mean/tail tradeoffs.** Mean and P95 patient LOS point estimates favor opposite policies in 0/72 holdout cells; both opposite directions are Holm-supported in 0. Full paired estimates and uncertainty are retained. Near-zero sign differences are not automatically substantive tradeoffs.

**Q6. Observable components.** Every paired seed satisfies ΔmeanLOS = 5×Δmean physical wait, because service samples, assignment-to-check-in samples and zero inter-service assignment gaps are fixed. Thus the arithmetic LOS difference is accounted for by physical queue waiting. READY-to-service includes concurrent scheduling deferral and is not an additional nonoverlapping LOS component. This identity does not isolate why queues changed or quantify causal mediation.

**Q7. Independent holdout consistency.** Of 247 exploratory Holm-supported primary cell/metric findings, 247 are supported in the same direction by holdout. Point-estimate directions agree in 352/360 primary cell/metric comparisons. Endpoints are dependent, so these are descriptive agreement counts, not independent replications.

**Q8. Practically small effects.** At 600s, 16/18 mean-LOS intervals fit within ±5% of A. All-five-primary interval screens and 1/10% plus 30/60/300-second sensitivities are available. Relative screens are unavailable at zero A means; absolute screens remain defined. Four discrete intervals cannot locate a universal transition point.

**Q9. Production.** This is a controlled A/B evaluation inside a finite synthetic model, not clinical validation. It does not by itself justify removing pre-arrival workload accounting from production. Preserve the documented regime-specific benefits, harms, uncertainty and practically small effects rather than claiming one policy universally dominates.

**Q10. Conclusions for PA-6.** Synthesize the final evidence by service-specific capacity regime, separate historical discovery from fresh confirmatory results, preserve mean/tail and practical-significance distinctions, and explain the fixed-work accounting identity. PA-6 should carry forward the study’s conclusions and limitations, not introduce or tune a new routing algorithm under this A/B research question.

## Mean/tail discordance

| Interval / cell | Mean LOS Δ seconds | P95 LOS Δ seconds | Mean / tail Holm conclusions |
|---|---:|---:|---|

No opposite-sign mean/P95 patient-LOS point estimates occurred.

## Independent verification and repository protection

Independent raw-event reconstruction reuses the audited PA-4 verifier without invoking its metric implementation. It validates identities, same-state candidates/ties, chronological events, DAG unlocks, QR lifecycle, one active assignment, FIFO, service durations, delay samples, completions and primary metrics. Service busy times are independently tied to validated room totals. Queue occupancy percentiles receive an independent completed-record interval sweep.

Paired statistics and interval contrasts are independently recomputed. Student-t tails are checked by transformed-density quadrature rather than the analysis incomplete-beta method, and critical values use independent bisection. Holm adjustment is independently sorted and recomputed. Source/input hashes, stage sizes, seed pairing, configuration lock and unchanged historical/production files are checked. Figure source tables match saved analysis outputs.

## Limitations and final conclusions

This experiment estimates total A/B policy effects within the specified simulator and fresh-seed distribution. It does not separately identify causal contributions from concentration, step order or idleness. Deterministic arrivals, fixed batch size, synthetic service/travel distributions, static capacity, reused model choices and absent clinical calibration limit generalization. Heterogeneity remains confounded with 64% higher expected work. The final PA-6 synthesis should preserve these boundaries and the separate historical/exploratory/confirmatory evidence labels. No new algorithm or production change was introduced.

## Measured capacity by profile and interval

Retaining pre-arrival workload accounting (A) has Holm-supported lower mean LOS in 65/72 holdout cells; 7 are inconclusive and 0 favor B. Effects generally contract as arrivals spread out, but going below nominal capacity does not eliminate all practically large policy differences. No primary endpoint in PA-5 has a Holm-supported benefit for B.

At 600s, the exceptions to the illustrative ±5% mean-LOS screen are INDEPENDENT / HETEROGENEOUS / S3: B exceeds A by 596.53s [566.65, 626.40], or 10.50% of A; PARTIAL / HETEROGENEOUS / S3: B exceeds A by 418.98s [389.45, 448.52], or 7.38% of A. The intervals are ordinary paired 95% intervals, not simultaneous intervals.

| Profile / interval | Nominal maximum load | Mean global queue A / B | Mean time-weighted queue P95 A / B | Mean overall utilization A / B | Mean service D utilization A / B | Mean drain minutes A / B |
|---|---:|---:|---:|---:|---:|---:|
| HOMOGENEOUS / 150s | 1.000 | 4.609 / 8.780 | 8.833 / 15.615 | 80.035 / 76.098% | 80.12% / 76.17% | 66.442 / 84.661 |
| HOMOGENEOUS / 240s | 0.625 | 0.562 / 1.961 | 1.881 / 4.148 | 56.065 / 55.311% | 56.12% / 55.37% | 50.878 / 57.486 |
| HOMOGENEOUS / 450s | 0.333 | 0.053 / 0.173 | 0.333 / 0.644 | 31.608 / 31.574% | 31.64% / 31.61% | 48.841 / 49.743 |
| HOMOGENEOUS / 600s | 0.250 | 0.013 / 0.062 | 0.052 / 0.333 | 24.076 / 24.065% | 24.10% / 24.09% | 48.612 / 49.119 |
| HETEROGENEOUS / 150s | 3.000 | 29.726 / 30.769 | 58.481 / 59.833 | 51.502 / 50.785% | 94.29% / 92.98% | 549.113 / 560.596 |
| HETEROGENEOUS / 240s | 1.875 | 20.669 / 21.545 | 41.515 / 42.478 | 51.159 / 50.588% | 93.66% / 92.62% | 405.888 / 415.256 |
| HETEROGENEOUS / 450s | 1.000 | 1.363 / 2.129 | 2.819 / 4.004 | 49.838 / 49.360% | 91.24% / 90.37% | 80.791 / 89.207 |
| HETEROGENEOUS / 600s | 0.750 | 0.157 / 0.406 | 0.715 / 1.196 | 38.847 / 38.737% | 71.12% / 70.92% | 65.831 / 68.955 |

These are descriptive equal-weight means over workflows, delay conditions and 30 holdout seeds, not pooled patient-level inference. P95 queue values are averages of run-level time-weighted occupancy percentiles. Overall utilization is expressed in percent. Profile-specific bottleneck load, not aggregate load, defines the nominal regime.

## Mechanism observations

INDEPENDENT: mean same-state step-disagreement rate over under-capacity cells is 13.577% on A trajectories and 8.426% on B trajectories.

SEQUENTIAL: mean same-state step-disagreement rate over under-capacity cells is 0.000% on A trajectories and 0.000% on B trajectories.

PARTIAL: mean same-state step-disagreement rate over under-capacity cells is 5.314% on A trajectories and 3.969% on B trajectories.

A has more total idle room-seconds in 2/36 under-capacity cell means, fewer in 26, and ties in 8. Every seed satisfies Δidle=10×Δmakespan because service work is fixed. This full-window measure is not a causal measure of avoidable idleness.

Positive-duration idleness with a patient's own assigned room queued totals 0.000000 room-seconds across holdout. Binding commitments to another room do not establish feasible reassignment.

Positive physical queue waiting occurs in 1613/2160 under-capacity policy runs. A zero time-weighted queue P95 can coexist with short positive queues occupying less than 5% of the window.

## Within-seed workload contrasts

| Within-seed change | Mean-LOS contraction / expansion / inconclusive |
|---|---|
| Δ(240s) − Δ(150s) | 12 / 0 / 6 |
| Δ(450s) − Δ(240s) | 14 / 0 / 4 |
| Δ(600s) − Δ(450s) | 14 / 0 / 4 |
| Δ(600s) − Δ(150s) | 18 / 0 / 0 |

These prespecified contrasts remain exploratory. Contraction means the B−A mean-LOS difference decreases; expansion means it increases. Holm uses 72 contrasts per primary metric, separate from the confirmatory cell-effect families. Neither contraction nor expansion automatically indicates a policy reversal. Historical seeds are not included.

## Mean/tail patterns by nominal regime

| Regime | Opposite-sign mean / P95 point estimates | Both directions Holm-supported |
|---|---:|---:|
| over | 0 | 0 |
| boundary | 0 | 0 |
| under | 0 | 0 |

Historically, PA-4 reported B-favoring mean LOS in five cells at 10s and a mean-benefit/tail-penalty example for Independent/Heterogeneous/S3 (B−A mean −16.83 minutes, P95 +52.67 minutes). At 30s and 60s that example favored A on both endpoints. PA-5 finds no opposite-sign mean/P95 cell means at any new interval. This is cross-cohort descriptive context, not a paired historical-to-holdout contrast or a universal monotonic law. See the unchanged PA-4 executive summary.

## Completion and resumption provenance

The original four holdout workers and event verifier finished during the usage-limit interruption. Continuation audited all 4,320 existing traces, 2,160 paired inputs, 17 locked files and 17,845 protected originals. No missing traces, duplicate identities or partial atomic files remained; no simulation was rerun. See validation/resumption-audit.json. Final acceptance, reproducibility and file hashes are in validation/summary.json, validation/reproducibility.json, source-manifest.json and files-created.json.
