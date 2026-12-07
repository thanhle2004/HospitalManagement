# Phase AI-4C.3 — Candidate Value Learning v2

## Verdict

**LEARNING FAILED.** The expanded AI-4C.2 dataset does not support a candidate-value policy that satisfies the predeclared supervised reliability gate. Closed-loop development, confirmation, and the reserved holdout were therefore not executed.

## Frozen experiment

The experiment configuration was written before training. It fixes three model families, F0/F1/F2 features, three training seeds, bounded training, validation criteria, conservative threshold grids, disjoint development and confirmation pools, practical policy gates, and the one-time holdout rule.

The AI-4C.2 training and validation SHA-256 hashes matched their artifact manifest before fitting. The dataset was not regenerated, relabeled, filtered, balanced, or modified.

## Model comparison

Twenty-seven planned attempts completed: three families × three feature variants × three deterministic seeds.

| Family | Best feature/seed by within-family ranking | MAE (s) | RMSE (s) | Spearman | Pairwise accuracy | Top-action accuracy |
|---|---|---:|---:|---:|---:|---:|
| M0 Ridge | F0 / 5200001 | 6.689 | 11.404 | 0.145 | 0.559 | 0.505 |
| M1 Candidate-Aware Value | F0 / 5200003 | 6.712 | 11.492 | 0.089 | 0.570 | 0.500 |
| M2 Pairwise Ranking | F1 / 5200003 | 6.695 | 11.526 | 0.101 | 0.574 | 0.486 |

The best pairwise result was only 0.574 and its rank correlation remained weak. F1 and F2 did not provide a stable improvement over F0. Results and scenario-cluster intervals for all seeds are retained; the 3,073 candidate rows were not treated as independent scenarios.

The zero-delta predictor, immediate-ETA heuristic, always-SYSTEM behavior, and reproducible historical v1 model are reported as baselines. Historical v1 metrics are labeled as non-comparable because they use the older validation population.

## Conservative supervised gate

The best threshold candidate was diagnostic Ridge F0 at zero seconds:

- 50 alternative selections across 210 validation snapshots.
- 60.0% improvement precision.
- 34.0% degradation rate, with 6.0% exact ties.
- Mean realized snapshot delta: −0.882 seconds.
- P95 snapshot delta: +2.239 seconds.

The degradation rate exceeded the frozen 25% maximum. At a one-second threshold only seven alternatives remained, below the required 20 selections, while thresholds of 2.5 seconds or higher selected none. No family/feature/seed/threshold combination met all gate requirements.

The checkpoint in the artifact directory is the diagnostic best candidate needed for reproducibility; it is not an approved policy checkpoint and was never used for closed-loop evaluation.

## Controlled stop

Because the supervised gate failed:

- No closed-loop development scenarios were executed.
- No threshold was tuned on simulated policy outcomes.
- No confirmation scenarios were executed.
- No policy decision logs were generated beyond an explicit `NOT_EXECUTED` manifest.
- No reserved holdout scenario was simulated or inspected.
- No frozen final-evaluation seed was used.

This stop avoids converting a weak ranking signal into repeated routing deviations whose interactions are unsupported by the one-step labels.

## Architecture and leakage controls

M0 used training-only standardization and regularized Ridge regression. M1 used shared global and candidate encoders with a bounded scorer. M2 used the same shared scoring structure with within-snapshot pairwise preferences, excluded near ties, normalized pair contribution per snapshot, and used training-only affine calibration when delta seconds were required.

Candidate scoring is permutation equivariant because the same scorer is applied independently to each candidate. Runtime selection is restricted to the valid action mask and falls back to SYSTEM unless a calibrated threshold is met. F0/F1/F2 preserve the AI-4C.2 ordering and schema hash; future outcomes, realized durations, future arrivals, future queues, and raw arbitrary identifiers are excluded.

The research bridge exposes the already-validated F1/F2 observable feature extractor for possible live research evaluation. It changes no simulator transition, action enumeration, production routing, or metric logic.

## Engineering verification

- Dataset hashes and schema: PASS.
- Python research tests: 27 passed; one existing Gymnasium shape warning.
- Candidate permutation-equivariance and mask tests: PASS.
- Feature leakage and split-isolation tests: PASS.
- TypeScript typecheck: PASS.
- ESLint: PASS.
- Backend regression suite: PASS.
- Gymnasium environment check: PASS.
- Research replay and frozen SYSTEM-only parity tests: PASS.

The initial Python and Jest invocations encountered sandbox temporary-directory/cache write failures. Both were rerun with caches in an approved writable location; no test logic or source behavior was changed.

## Isolation confirmation

Production RoutingEngineService, MinEstimatedWaitingTimeStrategy, Prisma, benchmark algorithms, workflow semantics, event and queue scheduling, arrival and duration distributions, reward, metrics, observation schema v2, Candidate-Aware PPO, and the historical Candidate Value Model remain unchanged. No production deployment occurred.

## Recommendation

**C — Investigate target or model limitations.** The expanded data reduced the prior data-volume concern, but one-step long-horizon deltas remain weakly rankable and unsafe for conservative action selection. A future phase should revisit the target formulation or routing strategy rather than relax the validation gate or consume the untouched holdout.
