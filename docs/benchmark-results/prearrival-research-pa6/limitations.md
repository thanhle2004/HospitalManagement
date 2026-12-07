# Limitations and threats to validity

## Internal validity

The accounting intervention is isolated in one candidate-count term, with the same selector, lifecycle, exogenous samples and room capacity. Paired generation reduces random-input confounding. Nevertheless, deterministic same-time event ordering, immediate assignment, fixed capacity and full-drain finite batches define the estimand. A verification pass supports implementation consistency, not the truth of every model assumption. PA-6 checks immutable source hashes and saved statistical calculations; it does not claim a newly executed full event replay. LOS/wait and makespan/throughput/utilization dependencies constrain the number of distinct findings.

## Construct validity

Check-in delays are synthetic and room-independent. Service durations are not clinically measured. The experiments contain no no-shows, patient priority classes, emergency preemption, failed scans, cancellations or changing room staffing. All visits complete five mandatory services. ETA is a count-based expected-work score rather than a calibrated remaining-work or travel forecast. Mean and P95 outcomes describe different features and do not establish equal benefit for all patients. Heterogeneous processing adds total work as well as dispersion.

## Statistical validity

Historical seeds were repeatedly explored. PA-5's reserved holdout provides fresh-seed confirmation within the same model, without erasing historical selection or model-development dependence. Metric-specific Holm controls the registered family, not every comparison appearing across the research program. The five outcomes are dependent. Student-t inference with finite seed counts assumes an adequate approximation for paired mean differences. The scenario grid is finite; one cannot infer a universal continuous capacity threshold or a population of real hospitals. Secondary mechanisms and descriptive subgroup averages are not confirmatory interaction tests. Illustrative margins use the estimated A mean and do not constitute formal equivalence tests.

## External validity and supported conclusions

No deployment or clinical outcome validation was performed. Fixed 100-patient batches, five-service visits, static compatibility, unbounded assignment queues and continuously available staff omit operational heterogeneity. Deterministic arrival spacing is not a real hospital arrival process. Within those boundaries, the policy contrast remains informative: removing commitment information changes routing and patient timing, and A's advantages persist in many fresh holdout conditions, including selected conditions below nominal capacity. These limitations constrain generalization; they do not invalidate the measured within-model effects.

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

