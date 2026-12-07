# PA-6 provenance-aware evidence inventory

All phases compare the same A and B workload-accounting policies, three workflows (Independent, Sequential and Partial), and two processing profiles. Each run has a fixed batch of 100 patients and five services per patient. The seed is the paired replication unit; cells and endpoints sharing a seed do not become independent replications.

| Phase | Evidence role | Arrival interval (s) | Delays | Seeds/cell | Runs analyzed | Pairs analyzed | Unique runs added |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PA-1 | Original exploratory experiment | 10 | S0–S4 | 30 historical | 1,800 | 900 | 1,800 |
| PA-2 | Reanalysis of PA-1 | 10 | S1–S3 | same 30 | 1,080 | 540 | 0 |
| PA-3 | Recorded mechanism reanalysis | 10 | S1–S3 | same 30 | 1,080 | 540 | 0 |
| PA-4 | Historical arrival sensitivity | 10/30/60 | S1–S3 | same 30 | 3,240 | 1,620 | 2,160 |
| PA-5 discovery | Fresh exploratory experiment | 150/240/450/600 | S1–S3 | 10 fresh | 1,440 | 720 | 1,440 |
| PA-5 holdout | Locked independent validation | 150/240/450/600 | S1–S3 | 30 reserved | 4,320 | 2,160 | 4,320 |

The verified inventory contains **9,720 unique experimental run identities and 4,860 A/B pairs**. It is the union of PA-1's 1,800, PA-4's 2,160 additions and PA-5's 5,760 additions. The common S1–S3 comparison contains 9,000 unique runs and 4,500 pairs; the remaining 720 runs are PA-1 S0/S4 controls. PA-2 and PA-3 contribute analyses, not additional experimental runs. PA-4 reuses 1,080 historical 10-second runs. Forty-eight PA-5 validation fixtures are excluded. PA-1 deterministic replays and PA-4 preflight runs are not extra independent observations. This count concerns archived experimental identities, not every software-test invocation.

Historical seeds are 20261001–20261030. PA-5 exploratory seeds are 1730000001–1730000010; holdout seeds are 1730001001–1730001030. Its excluded validation seed is 1730099001. These sets are disjoint. Historical seeds were reused across PA-1–PA-4; therefore later historical phases do not independently validate earlier discoveries. PA-5 uses an independent reserved cohort within the same simulator and design assumptions, not independent validation in a real hospital.

## Phase-specific objectives, methods, findings and limitations

**PA-1.** The objective was an initial controlled comparison of including versus excluding pre-arrival commitments. Its 30 cells included the zero-delay S0 control and equal-mixture S4 in addition to S1–S3. Reported outcomes included mean/P95 physical waiting, mean LOS, mean READY-to-service, throughput and utilization; paired Student-t intervals were unadjusted. Archived independent event and statistical verification passed. Effects varied by workflow and delay; S0 was a negative control. The highly loaded synthetic batch and absence of multiplicity adjustment limit inferential claims. [S1]

**PA-2.** The objective was a statistical and interpretive reanalysis of the 18 S1–S3 cells. Four primary families—mean physical wait, P95 physical wait, mean LOS and mean READY-to-service—each used Holm across 18 cells. It added no simulations. Verification records report reconstructed archived events and independent statistics; PA-6 newly reproduces all 72 primary comparisons. Mean LOS favors A in 13 cells and B in five. P95 patient LOS is not one of these four original primary endpoints. Historical seed reuse and coupled outcome definitions remain limitations. [S2]

**PA-3.** The objective was to investigate recorded concentration, branch scheduling, same-state decisions, idleness and tails using the same 1,080 runs. Its paired intervals are exploratory and unadjusted, without new multiplicity-controlled primary claims. Existing event verification passed; PA-6 reproduces 798 saved scenario-level intervals and checks overlapping definitions. Greater commitment balance under A did not imply uniformly better mean LOS. Separate mechanism contributions are not identified by the recorded trajectories. [S3]

**PA-4.** The objective was arrival-intensity sensitivity. It added 30/60-second arrivals and reused the 10-second subset, yielding 54 cells. Five primary families added P95 patient LOS, with Holm across 54 cells per endpoint. Existing verification covered saved events, exact exogenous-sample parity and statistics. Mean LOS favors A/B/inconclusive in 13/5/0 cells at 10s and 18/0/0 at both 30s and 60s. All three arrival rates remained above nominal service capacity. Reused seeds and the overloaded range prevent interpreting PA-4 alone as low-load independent validation. [S4]

**PA-5.** The objective was service-capacity sensitivity and independent validation. The corrected matrix contains 72 cells per cohort. A preregistered exploratory cohort used 10 fresh paired seeds; a hash-locked holdout used 30 additional seeds. Five separate 72-cell Holm families apply within each stage, with holdout alone confirmatory. Existing complete event, pairing and statistical verification passed; PA-6 checks source hashes and independently reproduces both cohorts' primary statistics. Four discrete arrival spacings, a fixed synthetic model and illustrative practical thresholds limit generalization. The originally inconsistent 24-cell wording was explicitly corrected to 72 before simulation; it is not used anywhere in PA-6. [S5P][S5L]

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

