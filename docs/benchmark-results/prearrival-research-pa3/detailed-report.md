# PA-3 detailed report

## Scope and provenance

Analyze S1 (30–60 s), S2 (120–300 s), S3 (300–900 s), three workflows, two profiles, seeds 20261001–20261030. Source paths: ../prearrival-research-v1/{raw-runs.json,inputs,traces,files-created.json}; ../prearrival-research-pa2/{selected-runs.json,decision-reconstructions,statistical-comparisons.json,files-created.json}. Runtime semantics inspected in Backend/src/modules/simulation/prearrival-research/simulator.ts. Read-only helper definitions come from PA-2 analysis.py; no simulator or benchmark is invoked.

## Methods and units

Policy A includes pre-arrival + checked-in queue + in-progress counts in ETA; B excludes pre-arrival. Both multiply by room expected service duration. Same-state evaluation reconstructs candidates and the original tie order, validates chosen and alternate actions against original logs and PA-2, and never advances time or creates alternative outcomes. Recorded event array order is retained at identical timestamps. Candidate ETA fields are exactly derived, not originally logged.

For room r, P_r is pre-arrival, Q_r checked-in waiting, and I_r in progress (0 or 1). Active commitments C_r=P_r+Q_r+I_r; model physical occupancy Q_r+I_r. Check-in transfers membership P→Q without duplicating C; start transfers Q→I; completion removes the same patient-step. All counts are integrals over positive-duration half-open intervals within [first arrival,last completion]. Instantaneous event peaks are excluded and must not be compared to differently defined logged peaks.

Time-weighted pre-arrival imbalance = (1/T) ∫ mean over five services of |P_s1−P_s2| dt. Physical queue and active commitment imbalance replace P by Q and C. Assignment-count gap is the mean absolute difference of final cumulative assignment counts in each compatible room pair, with no time weighting. Workload imbalance is the time average of the population standard deviation across ten values C_r × expected service seconds; across-service duration differences contribute to it. Queue peak duration is total positive time at each room’s maximum Q, then averaged over rooms; rooms with peak zero receive duration zero. Room-level values, assignment shares and idle duration distributions are retained.

One active assignment per visit is verified, so pre-arrival, queue and service intervals are nonoverlapping. LOS = arrival→first assignment + sum(previous completion→next assignment) + sum(assignment→check-in) + sum(check-in→start) + sum(start→completion). Arrival→first service overlaps these components and is reported separately, not added again. READY waiting can overlap another service and is not additively summed into LOS. All service-completion→next-assignment gaps are verified through the records.

DAG roots/sinks/paths come from every archived input. Independent has five singleton paths; sequential A→B→C→D→E; partial has A→C→E and B→D→E. READY equals the maximum prerequisite completion or arrival for roots. Structural critical path uses expected service weights. Observed path service and READY-to-completion residence sums use ordered nonoverlapping steps on one path; different paths share nodes and must not be added. The observed longest residence path is not a causal critical path. Independent has multiple sinks, so a single terminal-merge measure is unavailable. Root-lineage count and READY alternatives are separate graph summaries.

## Statistical discipline

All inferential summaries use 30 paired seeds per cell. Δ=B−A; 95% exploratory paired interval = mean Δ ± t(0.975,29) SD(Δ)/√30, with t=2.045229642132753. No additional formal hypothesis tests are claimed. Intervals are not multiplicity adjusted or simultaneous. The 24/30 consistency rule in analysis/definitions.json is an interpretive heuristic, not a p-value. Within-cell Pearson correlations use paired seed differences and never estimate causal contribution. Undefined correlations are null. Patients, decisions and event intervals are not independent replicates. Workflow pooled percentages are equal-weight descriptive summaries of six cells. PA-2’s 144 statistical rows and 72 Holm-adjusted p-values are reverified.

PA-2 primary context: mean LOS favors A in 13 cells and B in 5; P95 physical wait A 10, B 2, inconclusive 6; READY-to-service A 17, B 1. Non-significance does not establish equivalence. Mean LOS delta equals five times mean physical-wait delta under identical fixed work/travel and zero assignment gaps. These are not independent outcome confirmations.

## All scenario cells

The table covers all 18 cells. Values are paired mean B−A; full intervals, sign counts and LOS/P95 correlations for every metric are in results/per-scenario-metrics.csv and the 90-row mechanism-evidence.md.

| Workflow/profile/delay | Δ pre-arrival imbalance | Δ physical queue imbalance | Δ assignment gap | Δ LOS (min) | Δ makespan (min) |
|---|---:|---:|---:|---:|---:|
| INDEPENDENT / HOMOGENEOUS / S1 | 0.060 | 0.314 | 0.160 | 3.557 | 3.382 |
| INDEPENDENT / HOMOGENEOUS / S2 | 0.550 | 0.866 | 0.520 | 2.154 | 20.287 |
| INDEPENDENT / HOMOGENEOUS / S3 | 1.605 | 2.107 | 2.560 | 4.552 | 68.783 |
| INDEPENDENT / HETEROGENEOUS / S1 | 0.021 | 0.125 | -0.027 | 5.097 | 4.003 |
| INDEPENDENT / HETEROGENEOUS / S2 | 0.183 | 0.287 | 0.360 | -2.241 | 15.622 |
| INDEPENDENT / HETEROGENEOUS / S3 | 0.667 | 1.043 | 1.547 | -16.826 | 46.631 |
| SEQUENTIAL / HOMOGENEOUS / S1 | 0.053 | 0.304 | 0.333 | 3.845 | 3.970 |
| SEQUENTIAL / HOMOGENEOUS / S2 | 0.513 | 2.138 | 3.733 | 7.598 | 22.213 |
| SEQUENTIAL / HOMOGENEOUS / S3 | 1.246 | 3.181 | 6.973 | 19.526 | 47.581 |
| SEQUENTIAL / HETEROGENEOUS / S1 | 0.016 | 0.115 | 4.720 | 3.173 | 3.106 |
| SEQUENTIAL / HETEROGENEOUS / S2 | 0.154 | 0.899 | 10.107 | 4.217 | 7.584 |
| SEQUENTIAL / HETEROGENEOUS / S3 | 0.531 | 1.530 | 7.600 | 8.134 | 11.241 |
| PARTIAL / HOMOGENEOUS / S1 | 0.050 | 0.141 | 0.267 | 1.218 | 2.254 |
| PARTIAL / HOMOGENEOUS / S2 | 0.501 | 0.581 | 0.467 | -22.645 | -22.306 |
| PARTIAL / HOMOGENEOUS / S3 | 1.457 | 1.392 | 2.227 | -35.923 | -25.987 |
| PARTIAL / HETEROGENEOUS / S1 | 0.018 | 0.083 | 1.907 | 2.819 | 2.996 |
| PARTIAL / HETEROGENEOUS / S2 | 0.168 | 0.427 | 7.040 | -5.558 | 8.183 |
| PARTIAL / HETEROGENEOUS / S3 | 0.584 | 0.720 | 3.813 | 2.320 | 28.113 |

## Focus evidence: sequential / homogeneous / S3

- assignmentCountGap: A 2.493, B 9.467; B − A +6.973 [95% CI +5.927, +8.020]; 30 positive / 0 negative seeds.

- commitmentImbalance: A 0.533, B 1.779; B − A +1.246 [95% CI +1.213, +1.279]; 30 positive / 0 negative seeds.

- physicalQueueImbalance: A 0.581, B 3.762; B − A +3.181 [95% CI +2.908, +3.454]; 30 positive / 0 negative seeds.

- maxPhysicalQueueSingleRoom: A 45.433, B 57.467; B − A +12.033 [95% CI +10.614, +13.453]; 30 positive / 0 negative seeds.

- idleWithCommitmentsRoomSeconds: A 13091.217, B 30050.032; B − A +16958.815 [95% CI +14548.398, +19369.233]; 30 positive / 0 negative seeds.

- losMeanSeconds: A 12210.929, B 13382.516; B − A +1171.586 [95% CI +1113.393, +1229.780]; 30 positive / 0 negative seeds.

The valid step order is fixed and same-state step disagreement is zero. This excludes changed service order as an explanation within the sequential workflow, while room choice and evolving congestion remain coupled.

## Focus evidence: partial / homogeneous / S3

- terminalReadyAfterArrivalSeconds (seconds unless count): A 12677.159, B 12702.275; B − A +25.116 [95% CI -105.106, +155.339]; 17 positive / 13 negative seeds.

- terminalFirstStartSeconds (seconds unless count): A 9699.680, B 4640.121; B − A -5059.559 [95% CI -5264.525, -4854.593]; 0 positive / 30 negative seeds.

- terminalReadyToStartSeconds (seconds unless count): A 4074.879, B 1894.402; B − A -2180.477 [95% CI -2341.105, -2019.849]; 0 positive / 30 negative seeds.

- terminalPhysicalWaitSeconds (seconds unless count): A 3475.508, B 1295.032; B − A -2180.477 [95% CI -2341.105, -2019.849]; 0 positive / 30 negative seeds.

- terminalStartToVisitCompletionSeconds (seconds unless count): A 299.504, B 299.504; B − A +0.000 [95% CI +0.000, +0.000]; 0 positive / 0 negative seeds.

- assignmentCountGap (seconds unless count): A 1.373, B 3.600; B − A +2.227 [95% CI +1.763, +2.690]; 28 positive / 0 negative seeds.

- losMeanSeconds (seconds unless count): A 17051.543, B 14896.182; B − A -2155.361 [95% CI -2425.146, -1885.575]; 0 positive / 30 negative seeds.

The terminal decomposition is exact per patient: LOS = time to E READY + E READY→start + E start→visit completion. Identical terminal service samples cancel in paired differences. This identifies where elapsed time differs, not why it changed. Earlier first E service across the hospital is a frontier statistic and must not be substituted for mean patient eligibility. Service-specific physical-wait differences below sum to the LOS difference because each visit executes all five services once.

| Service | Δ mean physical wait (seconds), paired 95% CI |
|---|---:|
| A | 1371.37 [1126.79, 1615.95] |
| B | -2312.91 [-2583.39, -2042.44] |
| C | 628.44 [545.27, 711.60] |
| D | 338.22 [303.93, 372.50] |
| E | -2180.48 [-2341.10, -2019.85] |

## Idle feasibility

Idle intervals are complements of recorded room busy intervals, including startup and terminal drain. Each interval retains next recorded check-in and next recorded start; null means none exists before the run ends. Window endpoints are derived boundaries, never invented event timestamps. Idle-with-commitments means P>0, not busy or queued patients. Idle while a compatible sibling queue is nonempty is measured separately.

The sufficient operational criterion for potentially avoidable idle is an idle room with its own compatible checked-in queue and available static capacity. There are zero positive-duration intervals satisfying it. Binding assignments prohibit treating sibling queues as immediately transferable. This refutes an observed failure to start service for an already eligible own-room queue; it does not refute unobserved benefits from different earlier assignments. Total idle room-seconds = 10T − total service seconds; fixed paired work implies Δidle=10ΔT. Startup, internal gaps and drain are reported to prevent interpreting longer observation windows as independent waste.

## Tail and throughput focus: independent / heterogeneous / S3

- losMeanSeconds, minutes: A 484.440, B 467.614; B − A -16.826 [95% CI -19.260, -14.391]; 0 positive / 30 negative seeds.

- losP95Seconds, minutes: A 714.332, B 767.002; B − A +52.670 [95% CI +50.234, +55.106]; 30 positive / 0 negative seeds.

- completionP50Seconds, minutes: A 466.263, B 470.222; B − A +3.959 [95% CI -1.231, +9.149]; 16 positive / 14 negative seeds.

- completionP90Seconds, minutes: A 690.753, B 737.937; B − A +47.184 [95% CI +44.279, +50.090]; 30 positive / 0 negative seeds.

- completionP95Seconds, minutes: A 728.343, B 775.572; B − A +47.228 [95% CI +45.192, +49.264]; 30 positive / 0 negative seeds.

- completionP99Seconds, minutes: A 759.893, B 806.605; B − A +46.712 [95% CI +44.562, +48.862]; 30 positive / 0 negative seeds.

- makespanSeconds, minutes: A 771.013, B 817.644; B − A +46.631 [95% CI +43.091, +50.170]; 30 positive / 0 negative seeds.

- slowServiceFirstStartSeconds, minutes: A 9.311, B 53.173; B − A +43.863 [95% CI +42.484, +45.241]; 30 positive / 0 negative seeds.

- slowServiceLastCompletionSeconds, minutes: A 771.013, B 817.644; B − A +46.631 [95% CI +43.091, +50.170]; 30 positive / 0 negative seeds.

Average patient LOS subtracts each patient’s own arrival; tail LOS is the 95th percentile of those durations. Completion percentiles use absolute timestamps from first arrival. Makespan is last completion minus first arrival. These metrics are distinct even with identical arrival schedules. The chart shows all 30 per-seed completion CDFs per policy and their mean order statistics, not a pooled patient-level confidence interval.

On average 53.90/100 patients have lower LOS under B; 6.17 B patients finish after the last A completion. Arrival-quartile mean LOS differences in seconds are +1082.89, +1889.12, -657.59, -6352.57. This distributional redistribution is consistent with the mean/tail tradeoff. It is not an isolated effect estimate of D ordering.

Runtime simulator.ts lines 133–138 define windowMs=now−origin and throughputPerHour=completed.size×3600000/windowMs. The window ends at the last completion; it is not a fixed observation horizon. UtilizationPct=100×sum room busy milliseconds/(10×windowMs). Identical completion counts and fixed work make throughput and utilization depend on the same denominator. D has expected duration 900 seconds in the heterogeneous profile and is the final-completing service in all 60 focus runs. Longer completion P95 as well as last completion prevents attributing the effect solely to one extreme final patient. Final outstanding work is recoverable from the saved room-state timeline (sum of P+Q+I); expected weighted work is not exact remaining service time of a busy patient.

## Interpretation, contradictions and limitations

**Q1 — Commitment concentration.** B has higher mean time-weighted pre-arrival room imbalance in 18/18 cells; 18/18 have at least 24/30 positive paired differences. Physical queue imbalance meets that consistency rule in 18/18. These concentration results do not imply uniformly higher mean physical waiting or LOS: B improves LOS in five cells. This is descriptive evidence, not an isolated causal effect.

**Q2 — Step versus room.** Equal-weight workflow summaries across six scenario cells: INDEPENDENT, A states: step 37.69%, room-only 18.03%; INDEPENDENT, B states: step 24.02%, room-only 26.10%; SEQUENTIAL, A states: step 0.00%, room-only 33.42%; SEQUENTIAL, B states: step 0.00%, room-only 28.54%; PARTIAL, A states: step 8.97%, room-only 29.52%; PARTIAL, B states: step 9.03%, room-only 27.45%. These are two selectors evaluated on each recorded state; the two state populations differ. Across-trajectory room comparisons match patient and service, and execution-order comparisons match patient. Sequential order divergence is zero.

**Q3 — Partial/Homogeneous/S3.** First E service in the hospital starts 84.33 minutes earlier under B, averaged across seeds. This is not the mean patient E start. Mean E eligibility changes by 25.12 seconds; terminal physical wait falls from 57.93 to 21.58 minutes. LOS changes by -35.92 minutes. Different branch order and redistributed arrivals to E accompany shorter E queueing despite greater room concentration. Their causal contributions cannot be separated.

**Q4 — Avoidable idleness.** A has lower mean total idle room-seconds in 16/18 cells; the two exceptions are Partial/Homogeneous/S2 and S3. No positive-duration idle interval has its own checked-in compatible queue. Idle with outstanding assignments and idle beside a queued sibling are observed, but binding assignments prevent calling these automatically avoidable. Total idle differences equal ten times makespan differences, so they cannot independently explain the LOS effects. A different assignment history might alter idleness; that counterfactual is unavailable.

**Q5 — Mean/tail tradeoff.** In Independent/Heterogeneous/S3, B changes mean LOS by -16.83 minutes while delaying the first D service by 43.86 minutes and increasing makespan by 46.63 minutes. Completion P95 changes by 47.23 minutes; patient LOS P95 rises 52.67 minutes despite the previously established reduction in step-level P95 physical wait. D is the last-completing service in every paired run. A lower average can coexist with later late completions; identical 100 completed visits divided by a longer window gives lower throughput.

**Q6 — Evidence strength.** Directly established: recorded state/decision differences, sequential invariance, patient decompositions, DAG unlocks and throughput identities. Descriptive: commitment concentration, branch-order/terminal-queue associations and service-D tail patterns. Not identifiable: independent causal contributions, mediation shares, counterfactual critical paths and benefits of reassignment.

**Q7 — Next controlled study.** Hold a deterministic rule over currently READY steps fixed, then compare room selection with versus without pre-arrival accounting. Preserve all lifecycle constraints. Subsequently cross this with the global joint selector in a registered factorial design using fresh paired seeds and an untouched holdout.

**Q8 — Production.** No production routing change is justified by these synthetic observational mechanism results. A controlled, externally calibrated study with prespecified benefit and safety guardrails is required.

The heterogeneous profile has 2460 versus 1500 expected service seconds per visit (64% more). Cross-profile contrasts cannot isolate heterogeneity from load. Selection and queues evolve jointly, simultaneous-event ordering and ties matter, and finite 100-visit windows include drain effects. No intervention isolates step versus room effects, no clinical outcomes are observed, and alternate actions have no recorded downstream counterfactual trajectory. No causal critical-path or mediation share can be estimated.

## Validation and reproducibility

validation/data-audit.json verifies source manifests, dataset and prior statistics. validation/reconstruction-checks.json checks all 5.076 million events, 540,000 decisions, unique memberships, lifecycles, QR transitions, duration samples, DAG ordering and terminal empty state. validation/independent-checks.json independently integrates stored state intervals, checks 108,000 patient decompositions and recomputes paired intervals from run-level values with an independently fixed t critical. Analysis-only unit checks cover graph paths, correlations and paired arithmetic. validation/integrity-after.json hashes protected original files. validation/summary.json records final gates. All timestamps are archived values or explicitly identified interval boundaries; no simulator runs or synthetic trajectories are produced.

## Figures

Charts 01–12 are provided as PNG, SVG and PDF. chart-data.json identifies or embeds their exact source values. Blue denotes A, teal B; in paired difference forests blue means positive B−A and teal negative B−A (not a claim of universal benefit), gray denotes intervals crossing zero. The evidence matrix uses grayscale categorical labels. Representative partial seed 20261019 is the existing PA-2 closest-to-median paired LOS seed; its first patient by ID with a changed order is selected transparently. It illustrates recorded behavior and is not the unit of statistical replication.
