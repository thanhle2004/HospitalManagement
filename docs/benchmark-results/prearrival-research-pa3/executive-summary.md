# PA-3 executive summary

Completed analysis of 1,080 archived runs, 540 pairs and 18 scenario cells. No simulations, new policies or production changes. All differences below are B − A.

**Q1 — Commitment concentration.** B has higher mean time-weighted pre-arrival room imbalance in 18/18 cells; 18/18 have at least 24/30 positive paired differences. Physical queue imbalance meets that consistency rule in 18/18. These concentration results do not imply uniformly higher mean physical waiting or LOS: B improves LOS in five cells. This is descriptive evidence, not an isolated causal effect.

**Q2 — Step versus room.** Equal-weight workflow summaries across six scenario cells: INDEPENDENT, A states: step 37.69%, room-only 18.03%; INDEPENDENT, B states: step 24.02%, room-only 26.10%; SEQUENTIAL, A states: step 0.00%, room-only 33.42%; SEQUENTIAL, B states: step 0.00%, room-only 28.54%; PARTIAL, A states: step 8.97%, room-only 29.52%; PARTIAL, B states: step 9.03%, room-only 27.45%. These are two selectors evaluated on each recorded state; the two state populations differ. Across-trajectory room comparisons match patient and service, and execution-order comparisons match patient. Sequential order divergence is zero.

**Q3 — Partial/Homogeneous/S3.** First E service in the hospital starts 84.33 minutes earlier under B, averaged across seeds. This is not the mean patient E start. Mean E eligibility changes by 25.12 seconds; terminal physical wait falls from 57.93 to 21.58 minutes. LOS changes by -35.92 minutes. Different branch order and redistributed arrivals to E accompany shorter E queueing despite greater room concentration. Their causal contributions cannot be separated.

**Q4 — Avoidable idleness.** A has lower mean total idle room-seconds in 16/18 cells; the two exceptions are Partial/Homogeneous/S2 and S3. No positive-duration idle interval has its own checked-in compatible queue. Idle with outstanding assignments and idle beside a queued sibling are observed, but binding assignments prevent calling these automatically avoidable. Total idle differences equal ten times makespan differences, so they cannot independently explain the LOS effects. A different assignment history might alter idleness; that counterfactual is unavailable.

**Q5 — Mean/tail tradeoff.** In Independent/Heterogeneous/S3, B changes mean LOS by -16.83 minutes while delaying the first D service by 43.86 minutes and increasing makespan by 46.63 minutes. Completion P95 changes by 47.23 minutes; patient LOS P95 rises 52.67 minutes despite the previously established reduction in step-level P95 physical wait. D is the last-completing service in every paired run. A lower average can coexist with later late completions; identical 100 completed visits divided by a longer window gives lower throughput.

**Q6 — Evidence strength.** Directly established: recorded state/decision differences, sequential invariance, patient decompositions, DAG unlocks and throughput identities. Descriptive: commitment concentration, branch-order/terminal-queue associations and service-D tail patterns. Not identifiable: independent causal contributions, mediation shares, counterfactual critical paths and benefits of reassignment.

**Q7 — Next controlled study.** Hold a deterministic rule over currently READY steps fixed, then compare room selection with versus without pre-arrival accounting. Preserve all lifecycle constraints. Subsequently cross this with the global joint selector in a registered factorial design using fresh paired seeds and an untouched holdout.

**Q8 — Production.** No production routing change is justified by these synthetic observational mechanism results. A controlled, externally calibrated study with prespecified benefit and safety guardrails is required.

Exploratory PA-3 intervals are unadjusted paired-seed intervals; they do not add multiplicity-controlled significance claims. PA-2’s Holm results remain contextual evidence. See detailed-report.md, mechanism-evidence.md and future-controlled-experiments.md.
