# Phase AI-4C.1 — Counterfactual Learnability and Data Sufficiency Audit

## Verdict

**DATA-LIMITED**, with a secondary **TARGET-LIMITED** finding.

Only 16 independent training scenarios produced records, validation contains 9 scenario clusters, grouped learning curves are highly sensitive to scenario composition, and scenario-bootstrap rank-correlation intervals are wide. Legitimate F1/F2 feature additions did not materially or consistently improve validation performance. The deterministic target is also diluted: 75/299 training-plus-validation labels are exactly zero and 96/299 are within ±1 second of final average wait.

The evidence does not show that more data alone will solve the problem. It shows that substantially more independent scenario clusters are necessary before feature or model learnability can be evaluated reliably.

## Primary recommendation

**A. Expand the counterfactual dataset.**

Use a new versioned experiment with substantially more independent training and validation scenarios, broader systematic decision-time coverage, and a newly reserved untouched holdout. Retain F0/F1/F2 side-by-side and scenario-level splitting. Do not begin PPO or production integration.

## Pipeline audit

The verified implementation is:

`Scenario → SYSTEM trajectory → decision snapshot → valid candidate → exact restored branch → paired deterministic label → pre-decision features → supervised prediction → validation threshold → closed-loop action or SYSTEM fallback`.

The zero selection rate was not caused by masks, candidate alignment, action mapping, sign inversion, threshold integration, or a closed-loop adapter bug. Every validation prediction was slightly positive—approximately +0.169 to +0.292 seconds—so no candidate crossed the required negative-delta threshold. Forcing selection by relaxing the rule enough to select all records would select 45 degradations and yield a +6.879-second mean delta.

## Dataset sufficiency

The AI-4C train and validation data contain 25 represented scenarios, 68 unique snapshots, and 299 candidate records. Candidate records are clustered within snapshots, which are clustered within scenarios; 299 is not the effective independent sample size.

| Property | Result |
|---|---:|
| Represented training scenarios | 16 |
| Validation scenarios | 9 |
| Training + validation snapshots | 68 |
| Candidate records | 299 |
| Candidate-count range | 2–10 |
| Exact-zero labels | 75 |
| Labels within ±1 second | 96 |
| Improvements ≤ −10 seconds | 32 |
| Degradations ≥ +10 seconds | 70 |

Fixed ordinals 0, 12, and 30 bias coverage toward early and SYSTEM-trajectory states. Scenarios without a multi-action decision at those ordinals contribute no record. Late states are particularly sparse: only two scenarios and five candidate records occur in the audit's late-time band.

Independent workflows account for 211 records, Partial for 50, and Sequential for 38. Sequential improvement frequency is only 10.5%, versus 37.0% for Independent and 22.0% for Partial. These imbalances limit stable cross-context learning.

## Label audit

Labels are deterministic, not statistically noisy: repeated replay of a snapshot/action produces the same trajectory and outcome. Difficulty comes from sparsity, dilution, clustering, and context dependence.

With 16 patients and five completed services each, every valid branch records 80 physical waits. Therefore:

`delta total physical waiting = 80 × delta final average physical waiting`.

This identity passed exactly for every audited record. Using total waiting instead of average waiting only rescales the same information. Remaining-horizon waiting can improve numerical emphasis, and binary or pairwise targets can improve interpretation, but they do not create missing information. P95 and LOS deltas represent genuinely different objectives and expose trade-offs rather than equivalent rescalings.

## Feature audit

F0 is the unchanged AI-4C 44-value input derived from observation schema v2. Research-only enhanced features were reconstructed from the same pre-decision snapshots without changing schema v2:

- F1 adds current queue ages, active elapsed time, expected residual time, aggregate queue/active workload, congestion imbalance, and candidate-room workload.
- F2 adds remaining patient-step progress, READY/completed fractions, unmet dependencies, transitive downstream complexity, and other READY-step count.

Expected residual time uses observable expected duration minus elapsed time. It never uses actual `endsAtMs`, realized future duration, future arrivals, or future events. Automated tests perturb those forbidden values and require identical features.

## Controlled learning curves

Small nonlinear validation Spearman results vary substantially by which scenario groups are included:

| Training scenarios | Observed Spearman range | MAE range |
|---:|---:|---:|
| 4 | 0.109–0.362 | 10.47–14.79 s |
| 8 | −0.043–0.287 | 10.72–11.75 s |
| 12 | 0.102–0.290 | 10.47–12.05 s |
| 16 | 0.226 | 10.93 s |

Performance does not improve monotonically with scenario count at this scale. Composition effects are comparable to or larger than the apparent learning signal. Zero and immediate-ETA baselines, ridge regression, a fixed-capacity nonlinear regressor, and the existing Candidate Value Model were compared under the same validation set.

![Grouped learning curve](../research_rl/artifacts/learnability-audit-v1/learning-curve.svg)

## Feature ablation

| Feature set | Model | MAE | Spearman | Pairwise ranking | Improvement precision |
|---|---|---:|---:|---:|---:|
| F0 | Ridge | 10.108 s | 0.266 | 0.596 | 0.333 |
| F1 | Ridge | 10.612 s | 0.298 | 0.606 | 0.348 |
| F2 | Ridge | 10.647 s | 0.250 | 0.606 | 0.366 |
| F0 | Nonlinear | 10.926 s | 0.226 | 0.596 | 0.320 |
| F1 | Nonlinear | 10.695 s | 0.266 | 0.606 | 0.314 |
| F2 | Nonlinear | 10.622 s | 0.260 | 0.612 | 0.333 |

F1 produces a small ranking increase but worse ridge MAE; F2 is mixed. The effects are not consistent across models and are small relative to scenario uncertainty. This does not support FEATURE-LIMITED as the primary verdict.

Scenario-cluster bootstrap 95% intervals for ridge Spearman are F0 [0.019, 0.424], F1 [0.072, 0.470], and F2 [−0.007, 0.431]. Nine validation scenarios are insufficient to separate these feature sets confidently.

![Feature ablation](../research_rl/artifacts/learnability-audit-v1/feature-ablation.svg)

## Threshold and calibration

The existing neural model's predictions are concentrated in a narrow positive range. Actual improvement frequencies within its five prediction bins range from 10.5% to 50%, without monotonic calibration. Hence the zero-action behavior is a calibration/model-output consequence, not an excessive threshold.

No validation threshold offers a defensible combination of nonzero coverage and acceptable degradation. Retaining SYSTEM fallback is recommended. The previously opened AI-4C holdout was not used for threshold analysis, ablations, learning curves, or feature design.

## Opportunity localization

Improvements remain heterogeneous:

- Congested states improve 37.0% of the time versus 26.7% in uncongested states.
- Higher-immediate-ETA candidates improve 45.6% of the time, confirming the long-horizon effect, but their mean delta remains positive overall.
- Step-and-room changes improve 42.6%; room-only changes improve 32.7%.
- Homogeneous records improve 37.3%; heterogeneous records improve 24.1%.
- Candidate-count and decision-time strata vary sharply, often with very few scenario clusters.

These are exploratory correlations, not validated routing rules. Full counts, scenario coverage, medians, worst degradations, and P95 trade-offs are in `opportunity-localization.csv`.

## Statistical interpretation

Scenario clusters—not candidate rows—are the independent units. The grouped subsample variation and bootstrap intervals show material sensitivity to scenario composition. No new scenarios were collected because the existing evidence already establishes the audit's conclusion: more independent clusters are required before competing data, feature, target, and model explanations can be separated reliably.

Secondary findings:

- **Target limitation:** many zero/near-zero global-average labels and strong contextual heterogeneity make ranking difficult, despite deterministic replay.
- **Model limitation:** the AI-4C model collapsed to narrow positive predictions, but ridge and nonlinear diagnostics also remain weak, so architecture is not the sole identifiable cause.
- **Feature limitation:** F1 showed a small exploratory ranking gain, but no consistent material improvement.
- **Threshold limitation:** not primary; permissive selection would degrade validation performance.

## Artifacts

Artifacts are under `research_rl/artifacts/learnability-audit-v1/` and include the pipeline audit, feature export and manifest, dataset/label sufficiency audit, feature inventory and definitions, leakage tests, grouped learning curves, ablations, calibration and threshold tables, opportunity localization, cluster uncertainty, SVGs, reproducibility metadata, and engineering verification.

## Isolation confirmation

Production routing, SYSTEM semantics, Prisma, benchmark algorithms, simulator transitions, queue and event ordering, arrivals, durations, DAG behavior, rewards, metrics, observation schema v2, and Candidate-Aware PPO remain unchanged. No frozen seeds, frozen benchmark, PPO evaluation, deployment, AI-4C.2, or AI-4D work was performed.
