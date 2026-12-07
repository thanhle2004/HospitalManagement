# Development efficacy report

Date: 2026-11-02. **NO-GO for independent holdout.** Nominee: **none**. The approved development matrix is complete. Holdout inputs and outcomes remain ungenerated.

## Execution and integrity

Exactly **6,720 development runs**, seeds 1832000001–1832000010, 100 patients and 500 steps/run: **672,000 completed visits /3,360,000 service records**. Arm totals: A_READY 1,200; A_FIFO 1,200; B_PREARRIVAL 3,600; C_NO_COMMITMENTS 720. No discarded, failed, substituted or additional runs. Each run has complete compressed inputs/results, a STARTED/COMPLETED ledger pair, independent event replay and a deterministic-content hash.

All **6,720 saved traces were reopened, checksum-verified and independently replayed** after execution. The 1,440 A_FIFO/B-S0 and B/C-S0 deterministic controls passed. Zero invalid actions, lifecycle/DAG/QR/FIFO violations, incomplete patients/steps or fallback actions. Locked source/config and protected working contents matched before and after execution. This certifies the controlled simulation contract, not full live-hospital equivalence.

No production routing, schema, API, protected research artifact, Hybrid policy, AI model, commit or push was changed. Existing unrelated working-tree changes were preserved. Only the new development module and development artifacts were written.

## Primary hypotheses: ten paired seed-domain observations each

| Hypothesis | Signed mean Δ (s) | Paired SD | 95% CI | p | Holm p | Sensitivity flags |
|---|---|---|---|---|---|---|
| H1 | 105.456 | 12.223 | [96.712, 114.200] | 5.78740638e-10 | 1.15748128e-09 | none |
| H2 | 15.574 | 3.512 | [13.062, 18.087] | 2.02265023e-07 | 2.02265023e-07 | none |
| H3 | 270.873 | 11.899 | [262.361, 279.385] | 9.73993742e-14 | 2.92198122e-13 | none |

- **H1:** signed difference 105.456s favors SYSTEM; Holm-supported development effect. This is development evidence, not independent confirmation.
- **H2:** signed difference 15.574s favors ROUND_ROBIN; Holm-supported development effect. This is development evidence, not independent confirmation.
- **H3:** signed difference 270.873s favors COMMITMENT_ACCOUNTING; Holm-supported development effect. This is development evidence, not independent confirmation.

Display-precision note: primary p-values are shown in scientific notation here; the report generator originally rounded them to eight decimal places. This presentation annotation changes no values, tests, conclusions or frozen source. Full precision remains in primary-hypotheses.json.

H1 is SQ−SYSTEM in the 16 positive-delay heterogeneous Independent/Partial cells. H2 is SYSTEM−RR in the eight positive-delay homogeneous Sequential cells. H3 is C−B READY-to-service in all 48 positive-delay cells. Positive signs favor SYSTEM, RR and included commitments, respectively. Holm adjusts exactly these three tests at familywise alpha .05. Full seed differences, 98.3333% simultaneous intervals, 10,000 fixed-seed bootstrap sensitivity and leave-one-seed ranges appear in `primary-hypotheses.json`. No patients or cells were treated as independent replications. No development result is labeled confirmatory.

## All five algorithms: B arm, equal weights across all 72 cells

| Algorithm | Mean wait (s) | P95 wait (s) | Mean LOS (s) | P95 LOS (s) | READY→service (s) |
|---|---|---|---|---|---|
| SYSTEM | 1245.031 | 4286.050 | 9282.697 | 13921.487 | 2517.128 |
| SHORTEST_QUEUE | 1294.943 | 4710.672 | 9532.255 | 14441.761 | 2702.066 |
| ROUND_ROBIN | 1284.777 | 5307.563 | 9481.426 | 14361.341 | 3038.560 |
| LEAST_UTILISED | 1498.756 | 7120.992 | 10551.323 | 18026.761 | 3296.506 |
| RANDOM | 1418.728 | 6018.170 | 10151.181 | 16240.661 | 3294.829 |


These pooled means are descriptive. Per-cell means, SDs and ordinary seed-level 95% intervals for all nine metrics in every arm are in `algorithm-comparison.csv` (**6,048 rows**). Paired SDs, effects and ordinary intervals for **9,288 exploratory contrasts/endpoints** are in `exploratory-paired-comparisons.csv`. Rankings for each endpoint/cell are in `algorithm-rankings.csv`. An ordinary interval or lower point mean does not establish a safe or general winner.

| Algorithm | Lower mean cells | Higher mean cells | Tied cells |
|---|---|---|---|
| SHORTEST_QUEUE | 4 | 42 | 26 |
| ROUND_ROBIN | 27 | 40 | 5 |
| LEAST_UTILISED | 5 | 62 | 5 |
| RANDOM | 6 | 66 | 0 |


Counts above are descriptive directions, not 72 independent significance tests. S0 controls can create ties; they remain in the registered broad nomination population. Mean/P95 waits and patient LOS need not rank algorithms identically. Mean LOS and mean physical wait are linked by the model's fixed-work identity; they are not independent replications.

## Prespecified nomination and safety screening

| Algorithm | Mean wait Δ% | P95 wait Δ% | Mean LOS Δ% | Point failures /365 | Bound failures /365 | Nomination screen |
|---|---|---|---|---|---|---|
| SHORTEST_QUEUE | 4.009 | 9.907 | 2.688 | 111 | 137 | FAIL |
| ROUND_ROBIN | 3.192 | 23.833 | 2.141 | 151 | 174 | FAIL |
| LEAST_UTILISED | 20.379 | 66.143 | 13.667 | 257 | 274 | FAIL |
| RANDOM | 13.951 | 40.413 | 9.356 | 275 | 316 | FAIL |


The frozen RR-before-SQ rule selected **no candidate**. Eligibility requires at least 2% pooled mean-wait improvement, at most 2% pooled P95-wait and mean-LOS deterioration, zero violations, and all 365 patient/cell **point** screens. Only RR and SQ are eligible; exploratory LU/RANDOM results cannot enter nomination. All failures are retained in `nomination.json`.

The registered 365 constraints comprise 72 cells×five duration metrics plus five pooled constraints. The new pooled P95 patient-LOS guard requires both ≤2% and ≤60s deterioration. Cell limits remain additive: mean wait 2%+30s; P95 wait 5%+60s; mean LOS 2%+60s; P95 patient LOS 5%+120s; READY-to-service 2%+60s. These are approved synthetic-research screening tolerances, not historical HYB-1 rules or clinical safety standards. `safety-screens.csv` includes every transformed paired mean/SD/95% CI, point pass and simultaneous one-sided alpha=.05/365 upper bound for each alternative. Bounds are a family within one candidate; no across-algorithm safety claim is made.

| Algorithm | Endpoint | Cells failing point limit |
|---|---|---|
| LEAST_UTILISED | meanLosSeconds | 49 |
| LEAST_UTILISED | meanPhysicalWaitSeconds | 48 |
| LEAST_UTILISED | meanReadyToServiceSeconds | 48 |
| LEAST_UTILISED | p95LosSeconds | 52 |
| LEAST_UTILISED | p95PhysicalWaitSeconds | 55 |
| RANDOM | meanLosSeconds | 51 |
| RANDOM | meanPhysicalWaitSeconds | 48 |
| RANDOM | meanReadyToServiceSeconds | 56 |
| RANDOM | p95LosSeconds | 53 |
| RANDOM | p95PhysicalWaitSeconds | 62 |
| ROUND_ROBIN | meanLosSeconds | 27 |
| ROUND_ROBIN | meanPhysicalWaitSeconds | 26 |
| ROUND_ROBIN | meanReadyToServiceSeconds | 33 |
| ROUND_ROBIN | p95LosSeconds | 20 |
| ROUND_ROBIN | p95PhysicalWaitSeconds | 40 |
| SHORTEST_QUEUE | meanLosSeconds | 23 |
| SHORTEST_QUEUE | meanPhysicalWaitSeconds | 22 |
| SHORTEST_QUEUE | meanReadyToServiceSeconds | 18 |
| SHORTEST_QUEUE | p95LosSeconds | 15 |
| SHORTEST_QUEUE | p95PhysicalWaitSeconds | 28 |


Development nomination uses the approved point-screen rule. Simultaneous bounds are reported now and remain mandatory in independent confirmation; failure to establish a bound is not automatically proof of harm. A failed point limit identifies an observed excess over the research tolerance. Neither pooled improvement nor an exploratory favorable subgroup overrides a failed screen.

Matched-patient harm fractions/maxima are in `patient-harm-exploratory.csv`; concentration, check-in delay and drain summaries are in `congestion-diagnostics.csv`. Patient-level maxima are descriptive and are not replaced by step-level P95. Trace-level room integrals and idle-with-commitments diagnostics remain available. Idle beside a committed room is not automatically avoidable under binding assignments.

## What the arm comparisons identify

A_READY→A_FIFO changes queue discipline and completion-tie serialization. A_FIFO→B adds modeled assignment-to-successful-check-in delay while retaining FIFO; zero-delay equivalence is explicitly checked. B→C changes only SYSTEM commitment accounting, retaining early assignment and QR. Archived immediate-enqueue findings cannot be treated as production effects. Cell-specific delay/load interactions and concentration associations remain exploratory, not isolated causal mediation.

## Resource budget and limitations

Development simulation/orchestration CPU: **1548.702s**; wall time **5818.954s**. Saved-trace verification CPU: **150.030s**. Analysis CPU: **6.953s**. Measured prior qualification CPU 45.719s plus a conservative **600s reserve for unmetered earlier work** is charged to the cumulative 8 CPU-hour cap. Including lock checks and report generation so far, accounted CPU is **2400.529s (0.667h)**. Recorded peak memory across measured stages is **608.1MiB**, below 2GiB. Final disk/CPU totals and source/config digests are sealed in `final-manifest.json`. Stop-before-overrun projections were checked throughout; no resource cap was expanded.

Ten seed clusters provide limited inference; simultaneous safety bounds can be wide. Fixed 100-visit synthetic batches, always-available rooms, successful symbolic QR, room-independent travel/service draws, no no-shows/cancellations/manual priority and non-steady-state full-drain measurement limit external validity. The heterogeneous profile has 64% more expected work. Seed audit is repository-based and cannot exclude off-repository seed use. No real hospital or clinical benefit is established.

## Stop disposition

**NO-GO.** No candidate satisfies the registered development nomination rule, so stop before holdout. No holdout execution is justified under this protocol.

No hypothesis/domain/metric/margin/seed/priority was changed after outcomes. The protected holdout seeds 1833000001–1833000030 have no generated inputs or outcomes. Do not tune a Hybrid to rescue a negative result. A new study would require a new reviewed question and independent split.

## Reproduction

See `README.md` for exact commands, immutable lock, environment details and guarded archived-data verification. Original full simulation execution is recorded, not permission to rerun or overwrite artifacts. Analysis can be checked from saved data without any simulator or holdout access.

## Figures

![Mean physical wait](figures/mean-wait.png)
![P95 physical wait](figures/p95-wait.png)
![Patient LOS](figures/los.png)
![Descriptive cell rankings](figures/algorithm-rankings.png)

## Additional descriptive bridge context

See [lifecycle-bridge-context.md](lifecycle-bridge-context.md) for all homogeneous Sequential RR/SYSTEM cell estimates across A_READY, A_FIFO and B, including tail offsets. This is an extraction of frozen exploratory results, not a new confirmatory analysis.
