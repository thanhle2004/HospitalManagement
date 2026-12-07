# Phase AI-5A — Routing Objective and Learning Strategy Redesign

## Verdict

**HEURISTIC-FIRST RECOMMENDED.** Existing evidence supports routing opportunity but does not support another direct attempt to learn final episode waiting deltas. The strongest next step is a bounded paired evaluation of transparent, observable workload heuristics before any imitation, selector, or hybrid model is trained.

No simulation experiment or model training was performed in AI-5A. The reserved AI-4C.2 holdout and frozen benchmark seeds remain untouched.

## Consolidated evidence

Verified evidence:

- The research SYSTEM adapter delegates selection and tie-breaking to the production minimum-estimated-waiting strategy.
- Round Robin reduced mean waiting by 46.02 seconds in the homogeneous Sequential frozen benchmark cell, although P95 was slightly worse.
- SYSTEM materially outperformed Round Robin and Shortest Queue in heterogeneous Independent and Partial cells.
- Paired one-step counterfactuals prove that some valid alternatives improve final mean waiting under identical SYSTEM continuation.
- Candidate Value v2 failed its predeclared safety gate despite 160 independent scenarios and 27 controlled model attempts.
- Higher-immediate-ETA alternatives sometimes improve the long-horizon outcome, so immediate ETA is not a complete global objective.

Unsupported hypotheses remain explicitly separate: expected-residual routing has not yet demonstrated improvement; short-horizon targets have not yet demonstrated predictability; and SYSTEM fallback does not guarantee safety when a deviation classifier is wrong.

## Why Candidate Value Learning failed

The observed failure is consistent with a target problem, not simply insufficient model capacity:

- 1,081 of 3,073 labels were exactly zero and 1,340 were within ±1 second.
- Held-out Spearman remained approximately 0.09–0.15.
- Pairwise accuracy remained approximately 0.56–0.57.
- Top-action accuracy remained approximately 0.49–0.51.
- The best conservative candidate still degraded 34% of its selected alternatives.
- A one-step effect is diluted into a final mean over 100 completed service-wait observations.

Future arrivals and realized service durations plausibly contribute uncertainty, but their causal contribution has not been isolated. One-step labels also measure recovery under SYSTEM continuation rather than repeated learned-policy behavior.

## Alternative objectives

The primary short-horizon learning candidate is the paired change in cumulative physical waiting area over 15 simulated minutes:

`integral from t to t+15m of total physical room-queue length`

This is a future outcome used only as a label. It is more directly aligned with physical waiting than queue imbalance or completion count, but it can still miss delayed effects and worsen individual tail waiting.

Other documented targets include expected queued workload at ten minutes, queue imbalance, near-term completions, deterministic expected-residual ETA, and current observable congestion. The artifacts distinguish future prediction targets from current measurements and deterministic heuristic calculations; heuristic scores are not described as machine learning.

## Heuristic candidates

The primary candidate is Expected Residual Workload ETA:

`score = max(0, expectedServiceTime − activeElapsedTime) + queuedCount × expectedServiceTime`

Only valid actions are scored. Ties use the existing SYSTEM ordering. This differs from SYSTEM by replacing a full expected duration for an active service with its observable expected residual.

The bounded comparison also includes:

- Projected Workload: residual-workload ETA plus the candidate's expected service duration.
- Existing Round Robin.
- Conditional Round Robin/SYSTEM: Round Robin only for homogeneous Sequential scenarios, exact SYSTEM elsewhere.

Additional hypotheses—congestion balancing, DAG pressure, queue-age safety, and limited lookahead—are specified but excluded from the first experiment to avoid an uncontrolled search.

## Hybrid options

Five architectures are documented: learned congestion correction, learned short-horizon queue-area prediction, learned heuristic selection, uncertainty-aware residual ETA, and a rule-based safety wrapper.

Each requires exact SYSTEM fallback, valid-action-mask enforcement, explicit failure handling, and empirical calibration. Raw neural score margins are not treated as confidence. Hybridization is deferred until an underlying heuristic or short-horizon target passes an independent gate.

## Comparative assessment

The assessment uses an ordinal 1–5 rubric across objective alignment, tail alignment, learnability, observability, complexity, safety, evaluation cost, interpretability, robustness potential, simulator compatibility, and deployment compatibility. Scores are comparative judgments, not effect-size estimates.

Expected Residual Workload ETA ranks highest because it targets a concrete approximation in SYSTEM, uses only decision-time observable state, is deterministic, computationally cheap, explainable, and readily falsifiable. Its outcome benefit remains unverified.

## Predeclared AI-5B experiment — do not execute in AI-5A

Hypothesis: at least one predefined observable heuristic reduces paired mean physical queue waiting versus SYSTEM by at least 2%, without worsening mean P95 by more than 2%.

Strategies:

1. SYSTEM.
2. Existing Round Robin.
3. Expected Residual Workload ETA.
4. Projected Workload.
5. Conditional Round Robin/SYSTEM.

Population:

- 100 patients per scenario.
- Twelve factorial cells: three workflows × two processing profiles × balanced/uneven room allocation.
- Development seeds `5100001–5100036`, three scenarios per cell.
- Confirmation seeds `5101001–5101060`, five scenarios per cell.
- All seeds are new, non-frozen, and disjoint from the reserved holdout.

The development pool may select exactly one heuristic using a frozen lexicographic rule: first pass tail constraints, then minimize paired mean-wait delta. No formula or coefficient may change. Confirmation evaluates the selected heuristic once against SYSTEM with no tuning.

Primary analysis uses scenario-level paired differences and bootstrap confidence intervals. Secondary endpoints are P95 waiting, LOS, throughput, utilization, completed observations, invalid actions, disagreement rate, worst-seed behavior, and runtime overhead.

Maximum budget: 300 full simulations—180 development runs and 120 confirmation runs. Stop on SYSTEM parity failure, invalid action, metric/completion mismatch, budget excess, failure to reach the 2% development threshold, or confirmation uncertainty allowing more than 1% degradation.

If no heuristic passes, reject these heuristic definitions and investigate predictability of the 15-minute cumulative queue-area target without deploying a policy.

## Verification and isolation

Existing Python research tests, TypeScript typecheck, ESLint, backend regression tests, Gymnasium checks, replay tests, and the frozen SYSTEM-only parity matrix were run. Production RoutingEngineService, MinEstimatedWaitingTimeStrategy, Prisma, simulation timing, queues, workflow semantics, arrivals, durations, rewards, metrics, observation v2, PPO, and historical models remain unchanged.

No model was trained, no new scenario was simulated, no holdout outcome was inspected, and AI-5B was not started.

## Recommendation

Execute exactly the predeclared AI-5B heuristic experiment in a separately authorized phase. Require heuristic improvement before considering AI imitation or hybrid selection.
