# HYB-1 — Conditional budget and stop gates

Date: 2026-10-31. **Current disposition: INCONCLUSIVE — STOP. No HYB-2 execution is authorized.** Source IDs refer to [the evidence matrix](hyb1-evidence-matrix.md).

## Cost anchors

| Evidence | Classification | Recorded/recomputed cost and limitation |
|---|---|---|
| E07 dataset expansion | VERIFIED as recorded in `resource-utilization.json` and AI-4C.2 report | 160 scenarios, 3910 branch executions, approximately 41s orchestration, 486 MB peak RSS, 20.5 MB artifacts. About 10.6 ms/branch in the pilot. These are 20-patient historical immediate-queue cases. |
| E09 lookahead raw run records | VERIFIED by summation | 24 Lookahead-2 runs total 199.13s; 24 Lookahead-3 runs 200.70s. About 8.3s per 100-patient planner episode including harness costs. Mean planning time about 12.7ms/decision; P95 about 24.6ms; maximum 96.9ms for depth two. |
| E08 heuristic runtime artifact | VERIFIED as recorded | Residual-workload overhead about 101ms/episode relative to SYSTEM; conditional RR about 48ms/episode. These are differences, not complete runtime estimates. |
| E04 AI-3D.2 report | VERIFIED as recorded | Ten 10240-step PPO runs: 2883.1s training alone, excluding evaluation. Further PPO is not recommended. |
| E07 Candidate Value v2 config/results | VERIFIED | 27 attempts, three families × three feature sets × three seeds; <=80 epochs, <=10000 parameters. **UNKNOWN:** comparable complete training wall time; do not infer it from dataset generation time. |

## Hypothetical HYB-2 through HYB-5 plan

**INFERRED [E01,E07–E12]:** Phase definitions below are budget proposals because no HYB-2–5 protocol is currently frozen. They are conditional ceilings, not permission to start. Human effort is the dominant cost. Use local CPU; no GPU or paid compute is necessary. Dollar cost is UNKNOWN without machine/energy rates.

| Phase | Proposed bounded scope | Scenario/run ceiling | Estimated local runtime | Estimated human effort |
|---|---|---|---|---|
| HYB-2 | Qualify pre-arrival semantics, feature boundary, replay codec and new split; only if separately approved after this STOP | Initially zero efficacy runs; then <=12 paired pilot scenarios × SYSTEM + one deterministic proposal = 24 full runs, <=100 replay parity branches | 10–30 min including focused checks/startup; simulation arithmetic alone likely minutes or less | 1–2 working days |
| HYB-3 | Compare the two frozen deterministic candidates; optional single small learned abstaining gate only after target labels qualify | 24 development scenarios × at most four policies = 96 full runs; optional <=160 target scenarios × six snapshots × five branches = 4800 branches; <=3 learner seeds, one model family | 15–60 min CPU; stop at 60 min, <=2 GB RAM and <=250 MB new artifacts | 1–2 days |
| HYB-4 | One frozen selected policy, paired independent confirmation; no retuning after opening | 24 confirmation scenarios × SYSTEM + winner = 48 full runs | 5–20 min including checks; 48 × 8.3s is a conservative lookahead-based 6.6 min anchor | 0.5–1 day |
| HYB-5 | One-time frozen holdout, only after all prior gates | 40 holdout scenarios × SYSTEM + frozen winner = 80 full runs | 5–20 min including checks; 80 × 8.3s gives an 11.1 min lookahead-based anchor | 0.5–1 day |

**INFERRED [E07,E09,E11]:** Aggregate conditional ceiling: 248 full runs, 4900 replay branches, roughly 35–130 minutes CPU and 3–6 working days. Pilot timing must replace extrapolation before larger work. At historical pilot rate, 4800 branches would cost about 51s, but pre-arrival replay and 100-patient episodes can differ substantially; this is an anchor, not a promise. The optional learned-data budget requires its own disjoint training/calibration seeds and cannot consume the 24/24/40 policy evaluation pools. Confirmation and holdout costs disappear if earlier gates fail. None of this compute was spent in HYB-1.

## Gates that must be frozen before any later execution

All following rules are **INFERRED proposals [E01–E12]**. They preserve the prior 2% practical policy threshold rather than redefining historical failures as successes.

1. **Evidence and target gate:** require an explicit, reviewed equivalence contract for pre-arrival assignment, WAITING/CHECKED_IN/IN_PROGRESS counting, active assignment exclusion, event order, full-drain metrics and valid actions. Reproduce unchanged SYSTEM under zero and positive check-in delays. Require exact no-change replay parity for observations, actions, events, rewards and metrics. STOP on missing/unverifiable artifacts or any accounting/transition mismatch. Existing immediate-queue labels cannot satisfy this gate.
2. **Leakage gate:** use a whitelist of current observations and static definitions. Mutate unarrived records, realized durations, hidden end times, future check-in times, seeds and future events while holding observable state fixed; features and chosen deployable actions must remain identical. Check training-only preprocessing and scenario-grouped calibration. STOP if leakage cannot be excluded. Oracle outputs are diagnostic only and never used for policy selection.
3. **Split gate:** freeze unique seeds, scenario fingerprints, patient counts, delay regimes, 12-cell mapping and role assignments before outcomes. Exclude all exposed benchmarks, AI-4C v1 holdout, reused validation selections and every prior training/calibration scenario. Verify reservation status across available execution logs; document the limit of off-repository knowledge. Keep model-fitting, calibration, development, confirmation and final holdout separate at scenario level. STOP if a valid independent target evaluation split cannot be established. No holdout outcome may resolve a development ambiguity.
4. **Deterministic safety gate:** retain SYSTEM in every candidate comparison; validate any override against the authoritative action set. Zero invalid actions, no duplicated active assignments, complete patients/service waits, finite metrics and exact SYSTEM fallback required. Do not erase or downweight pre-arrival commitments. STOP on any failure rather than adjusting authoritative metrics or production behavior.
5. **Learned-gate prerequisite:** require evidence of observable predictability on independent calibration scenarios, at least 20 nontrivial alternative selections, >=55% improvement precision and <=25% degradation rate as minimum historical screening gates; additionally report harm severity and calibration uncertainty. These are necessary, not sufficient. Candidate Value v2 failed them. A learned gate must beat the deterministic proposal in paired development or be discarded. No new PPO, model-family sweep, outcome-driven label filtering or relaxed threshold to rescue a failure.
6. **Development policy gate:** pooled paired mean wait change <=−2%, pooled P95 change <=+2%, and no >2% pooled LOS deterioration. Report READY-to-service and physical wait separately; do not optimize physical queue wait by hiding pre-check-in delay. Publish cell-level harm and override frequency, not just pooled gains. If no candidate qualifies, STOP before confirmation. Post-hoc favorable cells cannot become a claimed confirmatory population without a new protocol and new development data.
7. **Confirmation gate:** choose exactly one frozen candidate before opening confirmation. Require the same practical endpoints plus scenario-cluster 95% upper mean-change CI <=+1%, zero invalid actions and all lifecycle checks. Use fixed paired denominators and scenario resampling; no patient/candidate pseudoreplication. Any failed gate stops holdout execution. Report multiplicity and the low power of small cell counts.
8. **Runtime gate:** before full execution, measure <=12-pair pilot. Suggested online planning ceiling: P95 <=50ms, maximum <=100ms, fallback <=5%; deterministic gates should normally be much cheaper. Freeze an operation limit and deterministic fallback. Stop at phase compute/memory/storage caps; do not silently extend training or simulations.
9. **Holdout gate:** evaluate frozen policy once after all earlier gates, with no threshold, feature, model, subgroup or seed changes. Require the predeclared practical and safety thresholds; otherwise record failure and stop. Do not proceed to deployment or a further HYB phase automatically. Preserve failed results and untouched historical artifacts.

## Current gate assessment

| Gate | HYB-1 assessment | Source/classification |
|---|---|---|
| Historical artifact readability/integrity | Available manifests match; selected raw policy effects corroborated; not every historical output has a checksum | VERIFIED, E03/E07/E08/E09 |
| Historical improvement opportunity | Narrow opportunity exists; no practical 2% pooled winner | VERIFIED, E03/E05/E08/E09 |
| Required pre-arrival improvement opportunity | Not established by immediate-queue policies or replay labels | UNKNOWN effect; INFERRED blocking applicability gap, E01/E02/E11 |
| Historical feature leakage boundary | Inspected feature paths exclude hidden futures; old mutation checks recorded | VERIFIED with stated limits, E10 |
| Target replay/features and independent evaluation | Seed capacity exists; target-compatible codec/adapter/split not qualified | UNKNOWN readiness, E07/E11/E12 |
| Learned conservative gate | No verified successful model; v2 screening failed | VERIFIED, E06/E07 |
| HYB-2 authorization | Not granted; do not execute | User HYB-1-only instruction |

**INFERRED [E01–E12]: Final disposition — STOP after HYB-1.** A later explicit approval could authorize a tightly bounded target-semantics qualification audit. Present evidence does not justify automatically advancing to HYB-2 or training a hybrid gate.
