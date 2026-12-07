# Unified pre-arrival accounting methodology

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

## Metrics

Let $e_{is}$, $r_{is}$, $b_{is}$, and $c_i$ denote physical queue entry, step readiness, service start, and visit completion. Let $a_i$ denote visit arrival. The metrics are

$$
W_{is}=b_{is}-e_{is},\quad R_{is}=b_{is}-r_{is},\quad L_i=c_i-a_i.
$$

Mean physical wait and mean READY-to-service average 500 completed service episodes. Mean LOS averages 100 completed visits. For sorted observations, the nearest-rank P95 is the value at rank ⌈0.95n⌉, counting ranks from one. P95 physical waiting therefore refers to 500 episode waits, whereas P95 patient LOS refers to 100 visit durations. A cell's reported P95 is the mean of its run-level P95s, not a pooled percentile over all patients from all seeds.

The observation window $T=\max_i c_i-\min_i a_i$ defines makespan. Throughput is (100 × 3600 / T) visits/hour when (T) is in seconds. Overall utilization is total busy room-seconds divided by (10T), expressed as a percentage; a service's utilization uses its two rooms and denominator (2T). Completion P95 is a percentile of completion timestamps relative to the common origin, not patient LOS. Time-weighted queue occupancy P95 is a percentile of queue-count occupancy over the full window, including empty periods; it is not a percentile of patient waiting time.

PA-1's workload-imbalance measure is a time-weighted across-room standard deviation in count-weighted expected seconds. PA-3 onward also reports commitment imbalance, the time-weighted mean absolute pre-arrival-count difference within the five compatible room pairs. These are not interchangeable. PA-3 defines terminal-E quantities for Partial; E is not a unique terminal service for Independent. The separate research-routing benchmark uses immediate enqueueing and READY-priority ordering and is outside this synthesis. Its queue measures are not merged with PA-series measures.

## Statistical design

For each cell and metric the estimand is the mean paired difference, Δ=B−A. Positive LOS/wait differences favor A. Paired seeds, not patients or service episodes, are the replication units. Ordinary paired 95% Student-t intervals use sample SD of seed differences and n−1 degrees of freedom: n=30 historically and in holdout, n=10 in PA-5 exploration. These are marginal intervals, not simultaneous or Holm-adjusted intervals.

PA-2 uses four separate 18-cell Holm families. PA-4 uses five separate 54-cell families. PA-5 uses five separate 72-cell families in each cohort; only its reserved holdout supports confirmatory inference. PA-6 preserves these families, rather than creating an unregistered global family across all phases. Historical-to-PA-5 contrasts are descriptive comparisons of different seed cohorts, never paired interactions. Existing within-seed interval contrasts retain their original exploratory status. No exploratory observations are pooled into the confirmatory sample.

The archived PA-5 lock binds 17 files covering preregistration, seeds, configuration, simulator dependencies and statistical methods. It records zero holdout inputs/outcomes at locking. Historical manifest hashes and locked hashes match at the start of PA-6. New PA-6 calculations independently derive Student-t tails by transformed-density quadrature and critical values by bisection, and independently recompute paired arithmetic and sorted Holm adjustment. The 990 unified primary estimates and 72 PA-2 primary comparisons match their saved sources. PA-3's 798 unadjusted scenario intervals are also reproduced. Earlier full event reconstruction is inherited and explicitly distinguished from these new checks.

## Fixed-work derivation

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

