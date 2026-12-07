# Impact of Pre-arrival Workload Accounting on DAG-based Hospital Patient Routing

## 1. Introduction

Patient-routing decisions may allocate room capacity before a patient reaches the room. Consequently, physical queues alone may not describe the work already committed to a resource. This chapter examines the impact of excluding those commitments from estimated workload in a DAG-based hospital routing model. It synthesizes five completed research phases and introduces no new experiment.

## 2. Research Motivation

The practical question is whether an apparently available room is already committed to patients in transit or awaiting check-in. Accounting for those patients may influence subsequent assignments, but changing joint step–room choices can also change service order. A balanced workload therefore cannot be assumed to guarantee lower mean or tail patient time. The research evaluates the total policy contrast, rather than presuming its direction.

![Figure 1. Research provenance: PA-1 through PA-5](charts/01-research-timeline.png)

**Figure 1. Research provenance: PA-1 through PA-5.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

## 3. Research Questions

The central question is: **What is the impact of excluding pre-arrival assignments from estimated room workload in a DAG-based hospital patient-routing system?** The subsidiary questions concern mean and tail outcomes, arrival intensity, DAG structure, service profiles, delay exposure, service-capacity thresholds, practical effect size and the strength of independent confirmation. Mechanism observations are used to interpret, not separately identify, causal pathways.

## 4. System and Routing Model

The intervention is restricted to the representation of outstanding work at routing time. Both policies immediately assign a patient when at least one step is READY and no active assignment exists. Both issue a QR-based pre-arrival assignment, preserve successful check-in, and use the same deterministic joint step–room selector. Policy B does not remove pre-arrival assignment. It omits outstanding pre-arrival WAITING assignments from the workload supplied to that selector. [CODE]

For room $r$, let $P_r$ be its active pre-arrival count, $Q_r$ its checked-in physical waiting count, $I_r$ its in-progress count, and $\mu_r$ its expected service duration. The implemented scores are

$$
\widehat W_{r,A}=(P_r+Q_r+I_r)\mu_r,\qquad
\widehat W_{r,B}=(Q_r+I_r)\mu_r.
$$

All eligible READY-step/compatible-room combinations are enumerated. The minimum score is selected, followed by step display order, room sort order, visit-step ID and room ID to break ties. The score uses the full expected duration for an in-progress service, not its residual time. It has no travel prediction, own-service-time term, or division by the number of rooms. Two rooms per service affect nominal capacity; they do not divide this per-room score. Including commitments makes outstanding assigned work visible, but the experiment does not measure calibrated ETA forecast error or prove that this score is an accurate individual waiting-time prediction.

The five services are A–E, with two compatible rooms each. Independent makes all five steps eligible at arrival; this does not permit concurrent services for one patient. Sequential is A→B→C→D→E. Partial consists of A→C and B→D, with both C and D preceding E. Every visit retains at most one WAITING, CHECKED_IN or IN_PROGRESS assignment, so multiple READY options represent a scheduling choice. The simulated physical queues use check-in-order FIFO and one concurrent service per room. [GEN]

A step becomes READY after its prerequisites complete. Assignment changes the visit-step to ASSIGNED and creates a WAITING assignment plus QR token. WAITING here means assigned but not physically checked in; it is distinct from the physical waiting queue. Successful QR consumption produces CHECKED_IN and queue entry. Service start produces IN_PROGRESS; completion produces COMPLETED, releases the room, and unlocks successors. Physical arrival, consumption and queue entry have zero extra processing time beyond the sampled assignment-to-check-in delay. All patients eventually check in and complete every service.

Homogeneous expected durations are 300 seconds for every service, totaling 1,500 seconds per visit. Heterogeneous durations for A–E are 300, 600, 420, 900 and 240 seconds, totaling 2,460 seconds. Thus (2460/1500-1=0.64): the latter has 64% more expected work. Cross-profile differences mix duration dispersion and total demand. Actual service durations follow the existing uniform ±20% sampling, rounded to whole seconds, and do not depend on assigned room.

S1, S2 and S3 sample assignment-to-successful-check-in delays uniformly over 30–60, 120–300 and 300–900 seconds, rounded to milliseconds. They are synthetic and independent of room distance, not observed hospital walking times. PA-1 additionally includes S0=0 and S4, an equal-probability mixture of S1–S3. The synthesis's seven-interval comparison uses S1–S3 only. Deterministic arrivals occur at $a_i=(i-1)t$, for 100 patients and interval (t). The run drains fully after the final arrival; there is no warmup or steady-state sampling.

Patient/service-keyed pseudorandom streams materialize service durations and delays before routing. The generator uses xmur3 hashing of seed and stream name followed by mulberry32. A/B policies share the same exogenous samples, and arrival-spacing changes preserve them within a seed. Disjoint seed identifiers and distinct deterministic sample vectors support isolation but do not mathematically certify independent pseudorandom streams. Production transaction concurrency, failed scans, staffing variation and manual queue management are not reproduced by the deterministic research event schedule. Production currently counts WAITING plus CHECKED_IN and then IN_PROGRESS in its ETA; automatic FIFO and continuously available rooms are research assumptions. [PROD][CODE]

![Figure 2. One workload-accounting intervention; two existing policies](charts/02-policy-accounting.png)

**Figure 2. One workload-accounting intervention; two existing policies.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

## 5. Experimental Methodology

**Table 1. Evidence provenance and experimental scope.**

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

For each cell and metric the estimand is the mean paired difference, Δ=B−A. Positive LOS/wait differences favor A. Paired seeds, not patients or service episodes, are the replication units. Ordinary paired 95% Student-t intervals use sample SD of seed differences and n−1 degrees of freedom: n=30 historically and in holdout, n=10 in PA-5 exploration. These are marginal intervals, not simultaneous or Holm-adjusted intervals.

PA-2 uses four separate 18-cell Holm families. PA-4 uses five separate 54-cell families. PA-5 uses five separate 72-cell families in each cohort; only its reserved holdout supports confirmatory inference. PA-6 preserves these families, rather than creating an unregistered global family across all phases. Historical-to-PA-5 contrasts are descriptive comparisons of different seed cohorts, never paired interactions. Existing within-seed interval contrasts retain their original exploratory status. No exploratory observations are pooled into the confirmatory sample.

The archived PA-5 lock binds 17 files covering preregistration, seeds, configuration, simulator dependencies and statistical methods. It records zero holdout inputs/outcomes at locking. Historical manifest hashes and locked hashes match at the start of PA-6. New PA-6 calculations independently derive Student-t tails by transformed-density quadrature and critical values by bisection, and independently recompute paired arithmetic and sorted Holm adjustment. The 990 unified primary estimates and 72 PA-2 primary comparisons match their saved sources. PA-3's 798 unadjusted scenario intervals are also reproduced. Earlier full event reconstruction is inherited and explicitly distinguished from these new checks.

![Figure 3. Experimental matrix and provenance](charts/03-factor-matrix.png)

**Figure 3. Experimental matrix and provenance.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

## 6. Evaluation Metrics

Let $e_{is}$, $r_{is}$, $b_{is}$, and $c_i$ denote physical queue entry, step readiness, service start, and visit completion. Let $a_i$ denote visit arrival. The metrics are

$$
W_{is}=b_{is}-e_{is},\quad R_{is}=b_{is}-r_{is},\quad L_i=c_i-a_i.
$$

Mean physical wait and mean READY-to-service average 500 completed service episodes. Mean LOS averages 100 completed visits. For sorted observations, the nearest-rank P95 is the value at rank ⌈0.95n⌉, counting ranks from one. P95 physical waiting therefore refers to 500 episode waits, whereas P95 patient LOS refers to 100 visit durations. A cell's reported P95 is the mean of its run-level P95s, not a pooled percentile over all patients from all seeds.

The observation window $T=\max_i c_i-\min_i a_i$ defines makespan. Throughput is (100 × 3600 / T) visits/hour when (T) is in seconds. Overall utilization is total busy room-seconds divided by (10T), expressed as a percentage; a service's utilization uses its two rooms and denominator (2T). Completion P95 is a percentile of completion timestamps relative to the common origin, not patient LOS. Time-weighted queue occupancy P95 is a percentile of queue-count occupancy over the full window, including empty periods; it is not a percentile of patient waiting time.

PA-1's workload-imbalance measure is a time-weighted across-room standard deviation in count-weighted expected seconds. PA-3 onward also reports commitment imbalance, the time-weighted mean absolute pre-arrival-count difference within the five compatible room pairs. These are not interchangeable. PA-3 defines terminal-E quantities for Partial; E is not a unique terminal service for Independent. The separate research-routing benchmark uses immediate enqueueing and READY-priority ordering and is outside this synthesis. Its queue measures are not merged with PA-series measures.

### 6.1 Fixed-work accounting identity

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

## 7. Experimental Results

PA-1 established that retaining or omitting commitments can change outcomes despite identical total sampled work. PA-2's 10-second S1–S3 reanalysis finds mean LOS favoring A in 13 cells and B in five. These historical exceptions demonstrate that better commitment balance is not a universal guarantee of lower mean LOS under a joint step–room selector. PA-4 extends the original cohort to 30s and 60s: all 18 cells at each interval favor A for mean LOS. All three historical intervals remain above nominal capacity. Their comparisons are exploratory, even where adjusted p-values are small. [S1][S2][S4]

**Table 2. Cell conclusions across arrival intervals (A/B/inconclusive).**

| Interval (s) | Evidence | Mean LOS A/B/? | P95 LOS A/B/? | Mean physical wait A/B/? | P95 physical wait A/B/? | READY A/B/? |
| --- | --- | --- | --- | --- | --- | --- |
| 10 | historical exploratory | 13/5/0 | 15/2/1 | 13/5/0 | 10/2/6 | 17/1/0 |
| 30 | historical exploratory | 18/0/0 | 18/0/0 | 18/0/0 | 7/0/11 | 18/0/0 |
| 60 | historical exploratory | 18/0/0 | 16/0/2 | 18/0/0 | 10/0/8 | 18/0/0 |
| 150 | PA-5 holdout | 18/0/0 | 16/0/2 | 18/0/0 | 13/0/5 | 18/0/0 |
| 240 | PA-5 holdout | 18/0/0 | 15/0/3 | 18/0/0 | 12/0/6 | 18/0/0 |
| 450 | PA-5 holdout | 14/0/4 | 11/0/7 | 14/0/4 | 9/0/9 | 15/0/3 |
| 600 | PA-5 holdout | 15/0/3 | 10/0/8 | 15/0/3 | 9/0/9 | 15/0/3 |

**Table 3. Independent holdout primary evidence and effect-size ranges.**

| Primary endpoint | A benefit | B benefit | Inconclusive | Range of cell mean Δ (s) |
| --- | --- | --- | --- | --- |
| Mean patient LOS | 65 | 0 | 7 | +0.00 to +2336.08 |
| P95 patient LOS | 52 | 0 | 20 | +0.00 to +4260.11 |
| Mean physical wait | 65 | 0 | 7 | +0.00 to +467.22 |
| P95 physical wait | 43 | 0 | 29 | -25.14 to +1445.03 |
| Mean READY-to-service | 66 | 0 | 6 | +0.00 to +1522.79 |

The full cell-level estimates and uncertainty are retained in the accompanying primary-effect appendix. No exploratory observations are added to the holdout sample. Each P95 estimate is an average of run-level percentiles.

At historical 10-second arrivals, Independent/Heterogeneous/S3 illustrates a mean–tail conflict: B−A mean LOS is -16.83 minutes, while P95 patient LOS is +52.67 minutes. The means favor different policies. That example favors A on both endpoints at 30s and 60s. In the fresh holdout, no cell has opposite-sign mean and P95 patient-LOS point estimates, although P95 conclusions remain inconclusive more often than mean conclusions. Absence of a cell-level mean–tail conflict does not imply every patient benefits, nor does it eliminate individual-seed tradeoffs. The historical-to-holdout comparison is descriptive across cohorts. [S3][S4][S5]

![Figure 4. Mean patient LOS — saved historical and confirmatory effects](charts/04-mean-los.png)

**Figure 4. Mean patient LOS — saved historical and confirmatory effects.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

![Figure 5. P95 patient LOS — saved historical and confirmatory effects](charts/05-p95-patient-los.png)

**Figure 5. P95 patient LOS — saved historical and confirmatory effects.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

![Figure 6. Mean physical wait — saved historical and confirmatory effects](charts/06-mean-physical-wait.png)

**Figure 6. Mean physical wait — saved historical and confirmatory effects.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

![Figure 7. Mean READY-to-service — saved historical and confirmatory effects](charts/07-ready-to-service.png)

**Figure 7. Mean READY-to-service — saved historical and confirmatory effects.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

## 8. Capacity Sensitivity

Nominal service load is \(\rho_s=\mu_s/(2t)\). A heterogeneous system can exceed service D's capacity even when an aggregate indicator looks less congested. Homogeneous service load reaches one at 150s; heterogeneous D reaches one at 450s. At 600s every service is nominally below one. These are demand/capacity ratios, not measured busy fractions or proofs of stationary stability for a finite deterministic-arrival batch.

At the two profile-specific boundaries, mean LOS favors A in 17/18 cells, with one inconclusive. In 14 cells the entire ordinary mean-LOS interval exceeds +5% of A. Below nominal capacity, mean LOS favors A in 30/36 cells, with six inconclusive and none favoring B. Measured queues persist at 600s. These observations reject the proposition that a nominal load below one necessarily makes the accounting choice irrelevant in this model. They do not locate a universal continuous transition threshold.

**Table 4. Service-specific nominal capacity regimes.**

| Interval (s) | Homogeneous: each service ρ | Heterogeneous: D ρ | Nominal interpretation |
| --- | --- | --- | --- |
| 10 | 15.00 | 45.00 | both above |
| 30 | 5.00 | 15.00 | both above |
| 60 | 2.50 | 7.50 | both above |
| 150 | 1.00 | 3.00 | homogeneous boundary; heterogeneous above |
| 240 | 0.62 | 1.88 | homogeneous below; heterogeneous above |
| 450 | 0.33 | 1.00 | homogeneous below; D boundary |
| 600 | 0.25 | 0.75 | all services below |

**Table 5. Measured congestion at 600-second arrivals (descriptive averages).**

| Profile | Policy | Mean global queue | Mean overall utilization (%) | Mean D utilization (%) | Mean drain (min) |
| --- | --- | --- | --- | --- | --- |
| Homogeneous | A | 0.013 | 24.08 | 24.10 | 48.61 |
| Homogeneous | B | 0.062 | 24.07 | 24.09 | 49.12 |
| Heterogeneous | A | 0.157 | 38.85 | 71.12 | 65.83 |
| Heterogeneous | B | 0.406 | 38.74 | 70.92 | 68.95 |

![Figure 8. Service-specific nominal capacity across the tested intervals](charts/08-nominal-capacity.png)

**Figure 8. Service-specific nominal capacity across the tested intervals.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

![Figure 9. Mean LOS effect sizes across all tested conditions](charts/09-effect-size-heatmap.png)

**Figure 9. Mean LOS effect sizes across all tested conditions.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

**Table 6. Workflow, profile and delay differences at 600 seconds.**

| Factor | Level | Cells | Mean of cell Δ LOS (s) | Range of cell Δ (s) | A/B/? |
| --- | --- | --- | --- | --- | --- |
| workflow | INDEPENDENT | 6 | 142.14 | +0.00 to +596.53 | 5/0/1 |
| workflow | SEQUENTIAL | 6 | 60.89 | +0.00 to +261.30 | 5/0/1 |
| workflow | PARTIAL | 6 | 88.68 | +0.00 to +418.98 | 5/0/1 |
| processingProfile | HOMOGENEOUS | 9 | 31.45 | +0.00 to +104.66 | 6/0/3 |
| processingProfile | HETEROGENEOUS | 9 | 163.03 | +0.92 to +596.53 | 9/0/0 |
| delay | S1 | 6 | 1.30 | +0.00 to +5.99 | 3/0/3 |
| delay | S2 | 6 | 31.45 | +2.03 to +143.62 | 6/0/0 |
| delay | S3 | 6 | 258.96 | +81.62 to +596.53 | 6/0/0 |

Subgroup means are descriptive averages across different scenario cells. Vertical ranges in the associated figures are ranges of cell point estimates, not uncertainty intervals. They do not replace the paired cell-level tests.

![Figure 10. Workflow-specific mean LOS effects](charts/10-workflow-effects.png)

**Figure 10. Workflow-specific mean LOS effects.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

![Figure 11. Delay-specific mean LOS effects](charts/11-delay-effects.png)

**Figure 11. Delay-specific mean LOS effects.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

### 8.1 Practical size and persistent below-capacity effects

At 600s, 16/18 mean-LOS intervals fit within the illustrative ±5%-of-A margin. The remaining two are Independent/Heterogeneous/S3 and Partial/Heterogeneous/S3. Their B−A mean LOS effects are respectively +596.53 seconds (95% CI +566.65 to +626.40), or +10.50% of A, and +418.98 seconds (95% CI +389.45 to +448.52), or +7.38% of A. These correspond to additional mean visit time under B in the model, despite all services being nominally below capacity. No isolated mechanism is established by these contrasts.

Statistical detectability and practical size are distinct. A small nonzero effect can pass Holm with sufficiently consistent paired samples. Conversely, an inconclusive estimate can have meaningful uncertainty. The existing 1/5/10% and 30/60/300-second screens assess point magnitude and marginal-CI containment; the sensitivity tables in the final report and chapter report containment. Percent margins use the estimated A mean, and are unavailable when that mean is zero. Ratios show contained/defined cells, rather than silently treating undefined values as equivalent. These are illustrative screens, not formal equivalence tests, clinical thresholds or evidence of equal outcomes for all patients.

**Table 7. Detailed 600-second heterogeneous S3 effects.**

| Workflow | Endpoint | A mean (s) | B mean (s) | Δ [ordinary 95% CI] (s) | Δ/A | Holm p | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Independent | Mean patient LOS | 5,680.33 | 6,276.86 | +596.53 [+566.65, +626.40] | 10.50% | 2.22e-25 | A |
| Independent | P95 patient LOS | 6,503.33 | 7,822.55 | +1319.22 [+1214.43, +1424.01] | 20.29% | 9.34e-20 | A |
| Independent | Mean physical wait | 45.71 | 165.02 | +119.31 [+113.33, +125.28] | 260.98% | 2.22e-25 | A |
| Independent | P95 physical wait | 371.21 | 895.95 | +524.74 [+486.69, +562.79] | 141.36% | 7.19e-21 | A |
| Independent | Mean READY-to-service | 2,647.81 | 3,045.12 | +397.31 [+380.16, +414.46] | 15.01% | 3.17e-27 | A |
| Partial | Mean patient LOS | 5,676.44 | 6,095.42 | +418.98 [+389.45, +448.52] | 7.38% | 2.87e-21 | A |
| Partial | P95 patient LOS | 6,443.63 | 7,285.00 | +841.37 [+738.82, +943.92] | 13.06% | 8.64e-15 | A |
| Partial | Mean physical wait | 44.93 | 128.73 | +83.80 [+77.89, +89.70] | 186.49% | 2.87e-21 | A |
| Partial | P95 physical wait | 360.39 | 728.28 | +367.89 [+340.51, +395.26] | 102.08% | 1.46e-20 | A |
| Partial | Mean READY-to-service | 1,130.32 | 1,354.67 | +224.36 [+216.78, +231.93] | 19.85% | 3e-30 | A |

**Table 8. Whole-CI practical-size screens at 600 seconds (contained/defined cells).**

| Endpoint | ±1% | ±5% | ±10% | ±30s | ±60s | ±300s |
| --- | --- | --- | --- | --- | --- | --- |
| Mean patient LOS | 11/18 | 16/18 | 17/18 | 11/18 | 11/18 | 16/18 |
| P95 patient LOS | 8/18 | 14/18 | 15/18 | 8/18 | 9/18 | 14/18 |
| Mean physical wait | 0/12 | 0/12 | 2/12 | 14/18 | 16/18 | 18/18 |
| P95 physical wait | 0/6 | 0/6 | 0/6 | 9/18 | 9/18 | 15/18 |
| Mean READY-to-service | 10/18 | 13/18 | 16/18 | 12/18 | 14/18 | 17/18 |

![Figure 12. Statistical and practical effect size at 600-second arrivals](charts/12-practical-600s.png)

**Figure 12. Statistical and practical effect size at 600-second arrivals.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

## 9. Mechanism Interpretation

The recorded concentration evidence is consistent with commitments influencing room choice: B has greater mean pre-arrival imbalance in all 18 historical cells, yet it improves mean LOS in five of them. In holdout nominally under-capacity conditions, A has lower mean imbalance in 30/36 cells; the remaining six have tied means. Concentration is therefore informative about state representation but does not independently identify patient-outcome causation.

Independent and Partial workflows permit different READY-step choices, so the accounting change can alter both service order and room choice. Sequential provides a control: saved same-state step disagreement and execution-order divergence remain zero. Room choices can still differ. Same-state comparisons evaluate both selectors on a recorded state; A-state and B-state populations differ and cannot be treated as a controlled intervention on one isolated mediator.

In historical Partial/Homogeneous/S3, altered branch scheduling accompanies earlier first service at E and shorter terminal queue waits. In Independent/Heterogeneous/S3, later slow-service scheduling accompanies the mean–tail conflict. These are recorded associations, not estimated mediation shares. Total idle room-seconds satisfy Δidle=10×Δmakespan under fixed service work. No positive-duration own-room queued idleness is recorded. An idle room with pre-arrival commitments or a queue at its sibling is not automatically avoidably idle under binding assignments. PA-6 introduces no reassignment or alternative-action trajectories. [S3]

## 10. Discussion

The independent holdout supports all 247 exploratory Holm-supported cell/endpoint findings in the same direction. This consistency supports the registered within-model conclusions, but it is not a collection of independent replications because outcomes and cells share structure and seeds. Historical B-favoring cells demonstrate context dependence; the extended holdout supplies stronger fresh-seed evidence for the tested capacity range.

![Figure 13. Exploratory versus holdout consistency](charts/13-exploratory-holdout.png)

**Figure 13. Exploratory versus holdout consistency.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

![Figure 14. Independent holdout evidence and uncertainty](charts/14-evidence-summary.png)

**Figure 14. Independent holdout evidence and uncertainty.** Source: PA-6 synthesis of the saved records; numerical source mappings are in `charts/chart-data.json`.

The inspected production workload repository counts WAITING and CHECKED_IN assignments as waiting workload, then adds IN_PROGRESS. Thus A corresponds to its present accounting semantics. Retaining that accounting as the current default is supported provisionally by the verified within-model evidence: the reserved holdout does not demonstrate a Holm-supported benefit for B on any primary endpoint. This is an evidence assessment, not an instruction to deploy or alter the system. [PROD][S5]

Removal is not supported by the complete record. Historical B-favoring cases must remain visible, but they come from explored highly loaded conditions; they do not override the fresh holdout evidence in the extended capacity range. Conversely, the holdout does not prove A universally optimal, clinically superior, or superior in every individual seed or patient. No production change is justified solely by these synthetic comparisons.

Before operational deployment decisions, the relevant evidence would include observed arrival processes, service-time distributions by service and staffing state, assignment-to-check-in delays by route, no-show/cancellation/failed-scan frequencies, priority and emergency rules, room availability, queue-management practices, and patient-level outcome distributions. Operational and clinical stakeholders would need to define meaningful and acceptable effect margins and evaluate representative prospective behavior under governance. These are requirements for interpreting applicability, not additional PA-6 experiments or a proposed replacement policy. No feature flag, switch, policy or production code is added.

## 11. Threats to Validity

### Internal validity

The accounting intervention is isolated in one candidate-count term, with the same selector, lifecycle, exogenous samples and room capacity. Paired generation reduces random-input confounding. Nevertheless, deterministic same-time event ordering, immediate assignment, fixed capacity and full-drain finite batches define the estimand. A verification pass supports implementation consistency, not the truth of every model assumption. PA-6 checks immutable source hashes and saved statistical calculations; it does not claim a newly executed full event replay. LOS/wait and makespan/throughput/utilization dependencies constrain the number of distinct findings.

### Construct validity

Check-in delays are synthetic and room-independent. Service durations are not clinically measured. The experiments contain no no-shows, patient priority classes, emergency preemption, failed scans, cancellations or changing room staffing. All visits complete five mandatory services. ETA is a count-based expected-work score rather than a calibrated remaining-work or travel forecast. Mean and P95 outcomes describe different features and do not establish equal benefit for all patients. Heterogeneous processing adds total work as well as dispersion.

### Statistical validity

Historical seeds were repeatedly explored. PA-5's reserved holdout provides fresh-seed confirmation within the same model, without erasing historical selection or model-development dependence. Metric-specific Holm controls the registered family, not every comparison appearing across the research program. The five outcomes are dependent. Student-t inference with finite seed counts assumes an adequate approximation for paired mean differences. The scenario grid is finite; one cannot infer a universal continuous capacity threshold or a population of real hospitals. Secondary mechanisms and descriptive subgroup averages are not confirmatory interaction tests. Illustrative margins use the estimated A mean and do not constitute formal equivalence tests.

### External validity and supported conclusions

No deployment or clinical outcome validation was performed. Fixed 100-patient batches, five-service visits, static compatibility, unbounded assignment queues and continuously available staff omit operational heterogeneity. Deterministic arrival spacing is not a real hospital arrival process. Within those boundaries, the policy contrast remains informative: removing commitment information changes routing and patient timing, and A's advantages persist in many fresh holdout conditions, including selected conditions below nominal capacity. These limitations constrain generalization; they do not invalidate the measured within-model effects.

### 11.1 Evidence integrity

PA-6 hashes 32,504 protected original files and validates every entry in the five phase manifests, plus all 17 files in the PA-5 lock. Run identities include interval, workflow, profile, delay, seed and policy; matching fingerprints and source-trace hashes establish reuse rather than adding duplicate observations. Each unique identity has exactly one A/B partner. The PA-5 cohorts contain 72 cells with 10 exploratory and 30 holdout paired seeds per cell.

Newly reproduced: 990 unified primary comparisons, 72 PA-2 primary comparisons, 798 PA-3 exploratory scenario intervals, all new synthesis tables, and the fixed-work identity across 4,860 unique pairs. PA-5 confirms five separate families of 72 hypotheses; PA-4 retains families of 54; PA-2 retains families of 18. Newly audited: seed disjointness, saved trace hashes, source references, paired completeness and metric consistency.

Inherited and hash-audited: original event-level verification, lifecycle/FIFO checks, original exact RNG sample parity, and the prospective chronology recorded by the PA-5 lock and execution logs. PA-6 did not newly replay all events or independently witness the earlier chronology. It did not generate inputs or trajectories. The saved source definitions and verification records support the reconstruction, while the distinction prevents overstating the new audit.

No unresolved numerical discrepancy was found. Important definition differences were preserved: four versus five primary outcomes; 18/54/72-cell Holm families; physical-wait versus patient-LOS versus completion P95; across-room workload SD versus within-service commitment imbalance; and Partial-specific terminal E versus general service-E timing. Original files were not corrected or overwritten. The original PA-5 24-cell inconsistency is documented as resolved by the user's 72-cell correction before execution. See `analysis/definition-audit.json`, `analysis/source-audit.json` and `analysis/statistical-reproduction.json`.

## 12. Conclusion

The study establishes that pre-arrival workload accounting is consequential even when the routing selector is unchanged. A explicitly represents already committed work that B omits, and the intervention can alter step order, room allocation, queue waiting and LOS. Historical high-load exceptions show that the effect is context-dependent; the fresh holdout nonetheless provides consistent evidence for retaining accounting across the tested extended capacity range. Policy B has not demonstrated a Holm-supported benefit on any primary holdout endpoint.

The advantage often contracts as arrivals spread out, but meaningful model effects remain in selected long-delay heterogeneous conditions below nominal capacity. This supports retaining the current accounting semantics provisionally, not claiming universal optimality or real-world clinical superiority. The contribution is a provenance-aware, paired A/B evaluation across workflow, workload and delay conditions, with a locked independent seed cohort, explicit capacity interpretation and a verified fixed-work identity. The principal remaining uncertainty is transportability to operational hospital conditions and the separate causal contribution of the coupled routing mechanisms.

### Repository evidence references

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

