# PA-6 statistical and evidence integrity audit

PA-6 hashes 32,504 protected original files and validates every entry in the five phase manifests, plus all 17 files in the PA-5 lock. Run identities include interval, workflow, profile, delay, seed and policy; matching fingerprints and source-trace hashes establish reuse rather than adding duplicate observations. Each unique identity has exactly one A/B partner. The PA-5 cohorts contain 72 cells with 10 exploratory and 30 holdout paired seeds per cell.

Newly reproduced: 990 unified primary comparisons, 72 PA-2 primary comparisons, 798 PA-3 exploratory scenario intervals, all new synthesis tables, and the fixed-work identity across 4,860 unique pairs. PA-5 confirms five separate families of 72 hypotheses; PA-4 retains families of 54; PA-2 retains families of 18. Newly audited: seed disjointness, saved trace hashes, source references, paired completeness and metric consistency.

Inherited and hash-audited: original event-level verification, lifecycle/FIFO checks, original exact RNG sample parity, and the prospective chronology recorded by the PA-5 lock and execution logs. PA-6 did not newly replay all events or independently witness the earlier chronology. It did not generate inputs or trajectories. The saved source definitions and verification records support the reconstruction, while the distinction prevents overstating the new audit.

No unresolved numerical discrepancy was found. Important definition differences were preserved: four versus five primary outcomes; 18/54/72-cell Holm families; physical-wait versus patient-LOS versus completion P95; across-room workload SD versus within-service commitment imbalance; and Partial-specific terminal E versus general service-E timing. Original files were not corrected or overwritten. The original PA-5 24-cell inconsistency is documented as resolved by the user's 72-cell correction before execution. See `analysis/definition-audit.json`, `analysis/source-audit.json` and `analysis/statistical-reproduction.json`.

For each cell and metric the estimand is the mean paired difference, Δ=B−A. Positive LOS/wait differences favor A. Paired seeds, not patients or service episodes, are the replication units. Ordinary paired 95% Student-t intervals use sample SD of seed differences and n−1 degrees of freedom: n=30 historically and in holdout, n=10 in PA-5 exploration. These are marginal intervals, not simultaneous or Holm-adjusted intervals.

PA-2 uses four separate 18-cell Holm families. PA-4 uses five separate 54-cell families. PA-5 uses five separate 72-cell families in each cohort; only its reserved holdout supports confirmatory inference. PA-6 preserves these families, rather than creating an unregistered global family across all phases. Historical-to-PA-5 contrasts are descriptive comparisons of different seed cohorts, never paired interactions. Existing within-seed interval contrasts retain their original exploratory status. No exploratory observations are pooled into the confirmatory sample.

The archived PA-5 lock binds 17 files covering preregistration, seeds, configuration, simulator dependencies and statistical methods. It records zero holdout inputs/outcomes at locking. Historical manifest hashes and locked hashes match at the start of PA-6. New PA-6 calculations independently derive Student-t tails by transformed-density quadrature and critical values by bisection, and independently recompute paired arithmetic and sorted Holm adjustment. The 990 unified primary estimates and 72 PA-2 primary comparisons match their saved sources. PA-3's 798 unadjusted scenario intervals are also reproduced. Earlier full event reconstruction is inherited and explicitly distinguished from these new checks.

## Reproduced confirmatory evidence

| Primary endpoint | A benefit | B benefit | Inconclusive | Range of cell mean Δ (s) |
| --- | --- | --- | --- | --- |
| Mean patient LOS | 65 | 0 | 7 | +0.00 to +2336.08 |
| P95 patient LOS | 52 | 0 | 20 | +0.00 to +4260.11 |
| Mean physical wait | 65 | 0 | 7 | +0.00 to +467.22 |
| P95 physical wait | 43 | 0 | 29 | -25.14 to +1445.03 |
| Mean READY-to-service | 66 | 0 | 6 | +0.00 to +1522.79 |

## Fixed-work identity

For patient (i), service (s), and policy (p), let $D_{is}$ be the paired assignment-to-check-in delay, $S_{is}$ the paired service time, and $W_{isp}$ the physical wait. Since each of the five assignment-to-completion intervals is sequential for that patient and the next assignment occurs without an intervening assignment gap,

$$
L_{ip}=\sum_{s=1}^5(D_{is}+W_{isp}+S_{is}).
$$

Taking B−A cancels the paired delay and service terms. Averaging over (N=100) patients gives

$$
\Delta\bar L=\frac1N\sum_{i=1}^N\sum_{s=1}^5\Delta W_{is}
=5\left(\frac1{5N}\sum_{i,s}\Delta W_{is}\right)=5\Delta\bar W.
$$

PA-6 verifies this numerical identity for all **4,860 unique saved experimental pairs**, including PA-1 S0/S4. No exceptions exceed the numerical tolerance; the maximum absolute residual is 1.18e-11 seconds. The lifecycle conditions supporting the derivation were checked in earlier event-level verifications; PA-6 newly checks saved paired results, not a new full event replay. Mean LOS and mean physical waiting are consequently dependent outcomes, not two independent replications. READY-to-service can include time spent completing another eligible step, so adding it to physical wait, service and travel would double-count time. The identity accounts for the arithmetic difference but does not identify why queue waits changed; step order, room allocation and arrival patterns remain coupled. It is conditional on this fixed-work model, not a universal property of hospitals.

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

