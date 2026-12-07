# Phase AI-4C — Counterfactual Dataset and Candidate Value Learning

## Verdict

**FAILED.** The replay-valid counterfactual dataset is usable, but the initial Candidate Value Model did not learn a reliable improvement signal and demonstrated no closed-loop improvement over SYSTEM. The validation-selected conservative policy fell back to SYSTEM at every decision on both closed-loop validation and the one-time research holdout.

This is a model verdict, not a rejection of the counterfactual opportunity established in AI-4B.

## Dataset and leakage gates

The versioned configuration predeclared 18 training, 9 validation, and 9 research-holdout scenario seeds, plus 6 separate closed-loop validation seeds. All are disjoint from AI-4B seeds and frozen seeds 20261001–20261030.

The generator reused `ResearchEpisodeController`, `ResearchEpisodeSnapshotV1`, the existing action catalog, `CandidateObservationV2`, and SYSTEM compatibility policy. No second simulator or alternate transition implementation was introduced.

Generation produced:

| Split | Predeclared scenarios | Represented dataset seeds | Snapshots | Candidate records | Improved | Degraded | Tied |
|---|---:|---:|---:|---:|---:|---:|---:|
| Train | 18 | 16 | 45 | 202 | 68 | 86 | 48 |
| Validation | 9 | 9 | 23 | 97 | 25 | 45 | 27 |
| Research holdout | 9 | 8 | 22 | 95 | 36 | 33 | 26 |

Some predeclared scenarios had no qualifying multi-action snapshot at the fixed decision ordinals; they were not replaced. All 9 holdout scenarios remained in the final closed-loop evaluation.

The 394 records have unique snapshot/action keys. Replay parity, mask alignment, delta recomputation, finite-value checks, provenance, split isolation, and excluded-seed checks passed.

### Model-input boundary

The model receives exactly 44 numeric values:

- 8 observable global CandidateObservationV2 features.
- 12 features for the candidate being evaluated.
- 12 features for the SYSTEM candidate.
- A permutation-invariant mean of the 12 features over the valid candidate set.

It does not receive scenario seed, snapshot identity, physical candidate IDs, outcomes, labels, future arrivals, realized future durations, future events, future queues, or post-action state. Observable expected duration remains permitted; materialized realized duration does not enter `modelInputs`. Automated leakage tests enforce this boundary.

## Learning target and architecture

The target is `alternative final average physical queue wait − SYSTEM final average physical queue wait`, with SYSTEM continuation after the first action. It is a conditional value under SYSTEM continuation, not an optimal Q-value.

The small PyTorch model uses:

- A shared 12→16 candidate encoder for the alternative, SYSTEM candidate, and valid-set mean.
- An 8→16 global encoder.
- A 64→32→1 delta regressor.
- Huber loss and AdamW.
- Deterministic initialization and shuffle seeds.
- Validation early stopping with no hyperparameter sweep.

Training stopped after 23 epochs; epoch 3 was selected. The research holdout was not used for checkpoint or threshold selection.

![Training curve](../research_rl/artifacts/counterfactual-learning-v1/training-curve.svg)

## Predictive results

| Split | MAE | RMSE | Spearman | Pairwise ranking accuracy | Improvement precision | Improvement recall |
|---|---:|---:|---:|---:|---:|---:|
| Validation | 10.225 s | 15.232 s | 0.163 | 0.596 | 0.000 | 0.000 |
| Holdout | 6.897 s | 11.214 s | 0.178 | 0.420 | 0.000 | 0.000 |

The model predicted no improving alternative. Its validation MAE was slightly worse than the zero-delta baseline (10.213 s), although its RMSE was slightly better. Ridge regression had better validation rank correlation (0.266), but on holdout its ranking accuracy was only 0.415 and MAE was worse than the zero baseline. Immediate estimated-wait difference was strongly inadequate as a delta predictor.

Stratified workflow, processing-profile, candidate-count, and higher-immediate-wait results are in `prediction-stratified.json`. They do not support a reliable subgroup-specific rule.

## Conservative threshold

Threshold candidates from 0 to 20 seconds were evaluated on validation only. None produced an alternative selection because all predicted deltas were non-negative. The selected threshold was therefore 0 ms with zero selections and zero measured validation degradation. This is safe fallback behavior, not learned improvement.

## Closed-loop evaluation

The Candidate Value policy enumerated valid actions, identified SYSTEM, predicted alternative deltas, and fell back unless predicted improvement exceeded the validation-selected threshold.

| Evaluation | Policy | Mean wait | Mean P95 | Paired mean-wait delta vs SYSTEM | Alternative-selection rate |
|---|---|---:|---:|---:|---:|
| Validation, 6 seeds | SYSTEM | 408.092 s | 1667.333 s | 0 | — |
| Validation, 6 seeds | Candidate Value | 408.092 s | 1667.333 s | 0 | 0% |
| Validation, 6 seeds | Shortest Queue | 419.031 s | 1639.500 s | +10.940 s | — |
| Validation, 6 seeds | RandomValid | 553.548 s | 2292.167 s | +145.456 s | — |
| Holdout, 9 seeds | SYSTEM | 395.568 s | 1560.778 s | 0 | — |
| Holdout, 9 seeds | Candidate Value | 395.568 s | 1560.778 s | 0 | 0% |
| Holdout, 9 seeds | Shortest Queue | 400.365 s | 1568.667 s | +4.797 s | — |
| Holdout, 9 seeds | RandomValid | 468.935 s | 2019.333 s | +73.367 s | — |

Every policy completed all patients with zero invalid actions. Candidate Value equals SYSTEM exactly because it selected no alternatives. Prediction quality therefore did not translate into routing improvement.

![Holdout routing comparison](../research_rl/artifacts/counterfactual-learning-v1/holdout-routing-comparison.svg)

## Interpretation

The bounded dataset confirms diverse counterfactual labels but remains small and clustered. More importantly, CandidateObservationV2 lacks active residual service time, queue composition, explicit downstream DAG structure, and broader patient state identified in AI-4A. The initial model's conservative collapse is consistent with insufficient predictive information or sample support; this phase does not causally distinguish those explanations.

No post-holdout tuning was performed. A future version would require a new predeclared experiment and holdout. The most defensible next step is a feature-sufficiency study using research-only, decision-time state additions and substantially more scenario clusters—not PPO retraining or reuse of this holdout.

## Artifact inventory

Artifacts are under `research_rl/artifacts/counterfactual-learning-v1/` and include:

- Dataset contract, feature schema, and label schema.
- Leakage audit and automated tests.
- Split and dataset manifests with hashes.
- Train, validation, and holdout JSONL records.
- Integrity report and generation log.
- Prediction baselines and stratified evaluation.
- Model checkpoint, training summary, and training curve.
- Validation/holdout predictions and threshold selection.
- Closed-loop baseline and Candidate Value results.
- Scenario-paired statistical comparisons.
- SVG charts and reproducibility metadata.

## Isolation confirmation

Production routing, `MinEstimatedWaitingTimeStrategy`, Prisma, benchmark algorithms, simulation timing, event and queue ordering, arrivals, duration generation, DAG semantics, rewards, metrics, observation schema v2, and Candidate-Aware PPO were unchanged. No PPO training, frozen PPO evaluation, frozen benchmark execution, deployment, Phase AI-4D work, or post-holdout tuning occurred.
