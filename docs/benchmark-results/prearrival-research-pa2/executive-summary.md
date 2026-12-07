# PA-2 Executive summary

PA-2 analyzes the existing S1–S3 subset: 1,080 runs, 540 paired comparisons, 18 scenario cells and 30 seeds per cell. No simulation was rerun. A counts pre-arrival commitments in ETA; B still assigns immediately but omits those commitments from ETA.

| Primary metric | Holm favors A | Holm favors B | Inconclusive |
| --- | --- | --- | --- |
| Average physical wait | 13 | 5 | 0 |
| P95 physical wait | 10 | 2 | 6 |
| Average LOS | 13 | 5 | 0 |
| Average READY-to-service | 17 | 1 | 0 |

Adjustment is Holm within each metric’s 18-cell family. Original unadjusted intervals are preserved. LOS and mean physical waiting are dependent, as are throughput and utilization; these counts must not be treated as independent evidence.

**The effect depends on workflow, delay and outcome.** Holm-adjusted LOS favors A in 13 of the 18 cells and B in five. READY-to-service favors A in 17 and B in one. For P95 physical waiting, 10 favor A, two favor B and six are inconclusive after adjustment. Inconclusive is not equivalent.

- **Sequential / homogeneous / long delay:** A's commitment awareness avoids repeated assignments toward apparently empty but already committed rooms. B has greater room imbalance and queue peaks, with no step-order differences possible. LOS is **203.52 min for A versus 223.04 for B**.
- **Partial / homogeneous / long delay:** B changes branch order and starts the final merge service much earlier. Mean terminal-service physical waiting falls from about **58 to 22 min**, despite worse room concentration. LOS is **284.19 min for A versus 248.27 for B**. Earlier average intermediate starts under A explain why it still wins READY-to-service.
- **Independent / heterogeneous / long delay:** B reduces mean LOS and P95 physical waiting but starts the slow 900-second service later. Its makespan grows by **46.63 min**, lowering finite-window throughput. The 95th completion percentile is also later, so this is not merely a single extreme final patient.

**The evidence does not justify switching production accounting.** These are synthetic, highly loaded batches with fixed availability, successful check-in and room-independent travel. The policy comparison is controlled, but separate causal contributions of room balance, step order and idle capacity are not identified. The heterogeneous profile also has **64% more expected service work**, so it does not isolate heterogeneity alone.

Before a production change, use calibrated operational data, realistic availability/no-shows/travel/priority rules, prespecified practical and clinical thresholds, independent validation workloads, and a governed prospective shadow or staged evaluation. No production files or original PA-Research artifacts were changed.


Full methods, 18-cell tables, representative timelines and plots: [detailed-report.md](detailed-report.md). Reproduction instructions: [README.md](README.md).