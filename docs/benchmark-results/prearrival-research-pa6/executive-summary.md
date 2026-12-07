# PA-6 executive summary

The verified evidence supports provisionally retaining pre-arrival workload accounting. In the independent PA-5 holdout, A has lower mean LOS after Holm adjustment in **65/72 cells**, with **0 favoring B and 7 inconclusive**. B has no Holm-supported benefit on any primary holdout endpoint. Historical high-load exceptions remain important; this is not a claim of universal or clinical superiority.

The provenance-aware total is **9,720 unique experimental runs / 4,860 pairs**, not the sum of phase totals. PA-5 contributes 1,440 exploratory and 4,320 holdout runs with disjoint seeds. Its preregistration, 17-file lock and all historical manifests passed the PA-6 audit. No new simulation was executed.

| Primary endpoint | A benefit | B benefit | Inconclusive | Range of cell mean Δ (s) |
| --- | --- | --- | --- | --- |
| Mean patient LOS | 65 | 0 | 7 | +0.00 to +2336.08 |
| P95 patient LOS | 52 | 0 | 20 | +0.00 to +4260.11 |
| Mean physical wait | 65 | 0 | 7 | +0.00 to +467.22 |
| P95 physical wait | 43 | 0 | 29 | -25.14 to +1445.03 |
| Mean READY-to-service | 66 | 0 | 6 | +0.00 to +1522.79 |

At 600s, 16/18 mean-LOS intervals fit within the illustrative ±5%-of-A margin. The remaining two are Independent/Heterogeneous/S3 and Partial/Heterogeneous/S3. Their B−A mean LOS effects are respectively +596.53 seconds (95% CI +566.65 to +626.40), or +10.50% of A, and +418.98 seconds (95% CI +389.45 to +448.52), or +7.38% of A. These correspond to additional mean visit time under B in the model, despite all services being nominally below capacity. No isolated mechanism is established by these contrasts.

Statistical detectability and practical size are distinct. A small nonzero effect can pass Holm with sufficiently consistent paired samples. Conversely, an inconclusive estimate can have meaningful uncertainty. The existing 1/5/10% and 30/60/300-second screens assess point magnitude and marginal-CI containment; the sensitivity tables in the final report and chapter report containment. Percent margins use the estimated A mean, and are unavailable when that mean is zero. Ratios show contained/defined cells, rather than silently treating undefined values as equivalent. These are illustrative screens, not formal equivalence tests, clinical thresholds or evidence of equal outcomes for all patients.

At historical 10-second arrivals, Independent/Heterogeneous/S3 illustrates a mean–tail conflict: B−A mean LOS is -16.83 minutes, while P95 patient LOS is +52.67 minutes. The means favor different policies. That example favors A on both endpoints at 30s and 60s. In the fresh holdout, no cell has opposite-sign mean and P95 patient-LOS point estimates, although P95 conclusions remain inconclusive more often than mean conclusions. Absence of a cell-level mean–tail conflict does not imply every patient benefits, nor does it eliminate individual-seed tradeoffs. The historical-to-holdout comparison is descriptive across cohorts. [S3][S4][S5]

All **247/247** exploratory Holm-supported findings are supported in the same direction by holdout. These are dependent cell/endpoint comparisons, not 247 independent replications. The fixed-work identity holds across all 4,860 saved pairs.

PA-6 reproduces statistics and audits inherited verification; it does not claim new full event-level reconstruction. The finite synthetic batch, room-independent delays, fixed staffing and illustrative practical margins limit deployment conclusions. No production edits, new policies, commits or pushes are part of this work.

See [final report](final-research-report.md), [standalone thesis chapter](thesis-ready-chapter.md), [statistical audit](statistical-audit.md), and [complete holdout estimates](primary-effect-estimates.md).

The sources are repository research artifacts, not external clinical literature. [S1] documents the initial experiment; [S1D] is its original run index; [S2] contains the PA-2 statistical reanalysis; [S3] contains PA-3 mechanism intervals; [S4] supplies the historical arrival-sensitivity estimates; and [S5] supplies the independent holdout estimates. The preregistration [S5P], locked manifest [S5L], implementation [CODE], generator [GEN] and production workload repository [PROD] establish definitions and provenance. PA-6 reproduction is recorded in [AUDIT]. Full source hashes appear in `source-manifest.json`.

[S1]: ../prearrival-research-v1/report.md
[S1D]: ../prearrival-research-v1/raw-runs.json
[S2]: ../prearrival-research-pa2/statistical-comparisons.json
[S3]: ../prearrival-research-pa3/results/per-scenario-metrics.json
[S4]: ../prearrival-research-pa4/results/aggregated-metrics.json
[S5]: ../prearrival-research-pa5/confirmatory/results/aggregated-metrics.json
[S5P]: ../prearrival-research-pa5/preregistration.md
[S5L]: ../prearrival-research-pa5/lock-manifest.json
[CODE]: ../../../Backend/src/modules/simulation/prearrival-research/simulator.ts
[GEN]: ../../../Backend/src/modules/simulation/benchmark/benchmark-scenario.generator.ts
[PROD]: ../../../Backend/src/modules/routing/repositories/visit-assignments.repository.ts
[AUDIT]: analysis/statistical-reproduction.json

