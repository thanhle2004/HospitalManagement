# PA-5 preregistration — frozen before exploratory outcomes

## Question and corrected matrix
Estimate the total within-simulator effect of excluding pre-arrival WAITING commitments from room ETA across nominal capacity regimes. Exactly existing A/B, 150/240/450/600-second deterministic arrivals, all three original DAGs, two original duration profiles, S1/S2/S3, 100 patients and ten rooms. The user explicitly corrected the contradictory 24-cell count to **72 cells** (4×3×2×3), preserving 1,440 exploratory and 4,320 confirmatory runs. All 72 cells remain in scope.

## Policy and RNG invariants
Both policies assign before check-in and retain QR, one-active-assignment, compatibility, FIFO and joint step-room selection. Only inclusion of pre-arrival counts differs. Reuse unchanged PA-4 makeArrivalInput and original simulate. Keyed patient/service duration and delay streams are materialized before events; event order cannot shift their draws. Preserve original sampling, expected work (1500/2460 seconds), and room-independent delay. Seed identifiers are disjoint repository-audited sets, not proof of perfect statistical independence. Fixtures use their own excluded seed. No holdout inputs or outcomes are generated before lock.

## Outcomes and hypotheses
Primary: mean LOS, P95 patient LOS, mean physical waiting, P95 physical waiting, mean READY-to-service. Physical waiting=start−queue entry; LOS=completion−arrival; READY waiting=start−READY. Nearest-rank percentiles. Each metric/cell tests two-sided H0:E[B−A]=0 at alpha .05. Positive duration delta favors A. Seed is the unit: 10 exploratory pairs, 30 holdout pairs per cell. No patient-level pseudoreplication. Mean LOS and mean wait identity will be checked, not counted as independent replication.

Secondary: throughput, utilization, makespan, completion P95, time-weighted pre-arrival/queue imbalance, selector disagreement, idle time, global queue maximum, mean and time-weighted P95 queue occupancy, drain time and service-level capacity/utilization. Define physical queue P95 as the smallest queue count whose cumulative positive-duration occupancy covers at least 95% of the full first-arrival-to-last-completion window. Zero occupancy is included. This is different from patient wait P95. Existing global maximum snapshot semantics remain unchanged.

## Statistics and multiplicity
Report paired means, SD of differences, relative difference versus A mean (undefined at zero denominator), t-based ordinary 95% CI with df=n−1, two-sided paired t p, win/tie/loss counts. Apply Holm separately across **72 cells for each primary metric**, separately per stage. Holdout alone is confirmatory. Exploratory results and optional pooled 40-seed estimates are explicitly non-confirmatory. No combination of stage p-values. Ordinary intervals are not simultaneous or Holm-adjusted.

Within PA-5 seeds calculate delta(240)−delta(150), delta(450)−delta(240), delta(600)−delta(450), and delta(600)−delta(150). Each primary metric has a separate exploratory 72-contrast family (18 base cells×4 contrasts), per stage. Secondary comparisons are exploratory unadjusted. No paired historical-to-fresh-seed contrast. Historical 10/30/60 data are cross-cohort descriptive context only.

## Practical interpretation
Prespecified illustrative sensitivity margins: ±1/5/10% of the cell A mean and ±30/60/300 seconds for primary durations. Report point estimate within margin and whole marginal 95% CI within margin separately. Relative margins use an estimated denominator and are not formal equivalence tests. No clinical calibration or equivalence is claimed. Report mean/tail discordance without selecting favorable metrics. A non-significant result is not equivalence.

## Stage gates, missing runs and stopping
Before exploration: archive status/hashes, historical manifests, seed audit; test all four arrival spacings and samples; independently reconstruct excluded regression fixtures. Run all exploratory cells, verify counts, events, metrics, statistics, RNG and source integrity. Then write locked-analysis-plan.md and hash it with this preregistration, configuration, seed registry, execution sources and analysis methods. Holdout runner must verify the lock before generating any holdout input/outcome. No policy, factor, outcome, multiplicity or margin changes after lock. Fundamental defects stop execution; amendments must invalidate or qualify any affected confirmatory label.

Execute a fixed number of seeds, without optional stopping. Failed runs preserve existing atomic traces and log errors; deterministic missing-only resume under identical hashes. No outcome-based exclusions. Parallel workers partition independent run identities deterministically and do not share simulation state or RNG. Fixed cohort size; no statistical early stopping.

## Capacity and mechanisms
For every service rho=expected service seconds/(2×arrival interval). Measure realized room and service utilization, queues and drain; nominal rho is not measured utilization. Homogeneous boundary is 150s; heterogeneous D boundary is 450s; all services are below nominal capacity at 600s. Finite bursts/transient queues may persist. Effects identify switching A/B within this model, not independent mediation through concentration, step order or idleness. Sequential order divergence must remain zero. Idle beside another room's queue is not automatically avoidable under binding assignments.

## Protection and reporting
Historical PA-1–PA-4, production, frontend, schemas, existing selectors/RNG/lifecycle and unrelated AI/RL work are read-only. Only a new research orchestrator/tests and PA-5 artifacts are allowed. No new algorithm, normalization, maps, training, commit or push. Reports separate historical, exploratory and confirmatory evidence, disclose practical thresholds and all 72 cells. Final gates require 5,760 experimental runs/2,880 pairs plus separately labeled excluded fixtures, complete visits/steps, verified Holm and lock integrity.
