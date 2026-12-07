# PA-5 executive summary

Completed design: 1,440 exploratory runs using 10 fresh seeds and 4,320 confirmatory runs using 30 separately reserved seeds, all 72 cells. The user-approved correction from 24 to 72 cells preserves the specified full matrix and run totals. Forty-eight excluded regression fixtures are separate. No historical 10/30/60 simulation was rerun.

The confirmatory plan and method hashes were locked after exploratory validation and before any holdout input or outcome generation. Policies, model factors, primary metrics and testing rules were unchanged. Exactly the two existing policies were evaluated.

Retaining pre-arrival workload accounting (A) has Holm-supported lower mean LOS in 65/72 holdout cells; 7 are inconclusive and 0 favor B. Effects generally contract as arrivals spread out, but going below nominal capacity does not eliminate all practically large policy differences. No primary endpoint in PA-5 has a Holm-supported benefit for B.

At 600s, the exceptions to the illustrative ±5% mean-LOS screen are INDEPENDENT / HETEROGENEOUS / S3: B exceeds A by 596.53s [566.65, 626.40], or 10.50% of A; PARTIAL / HETEROGENEOUS / S3: B exceeds A by 418.98s [389.45, 448.52], or 7.38% of A. The intervals are ordinary paired 95% intervals, not simultaneous intervals.

## Confirmatory findings

A/B/? denotes Holm-supported A benefit, B benefit, or inconclusive across each 72-cell metric family. Ordinary 95% intervals are not simultaneous.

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

## Interpretation limits

Nominal offered load is not observed utilization. All services are nominally below capacity at 600s, but transient queues may remain. The heterogeneous profile has 64% more total expected work. Seeds are fresh and isolated from identifiable repository sets, but pseudorandom streams are not mathematically certified independent. Fixed 100-visit deterministic-arrival batches, room-independent delays and synthetic durations limit external validity. Practical margins are illustrative; no clinical equivalence claim is made.
