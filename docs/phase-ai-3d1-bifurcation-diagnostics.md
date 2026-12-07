# Phase AI-3D.1 — Training Bifurcation and Tie-Breaking Diagnostics

Date: 2026-10-13

## Scope

This phase analyzed the five existing AI-3C checkpoints without retraining, changing architecture, changing rewards, or using frozen seeds. Diagnostic scenario seeds were 34000001–34000003 with 20 patients over the established six conditions.

The deterministic common-state dataset contains 7,200 decision states: 1,800 each from SYSTEM, RandomValid, good checkpoint 410001, and poor checkpoint 410003 trajectories. All five final checkpoints were evaluated on every identical observation and valid-action mask before its source trajectory advanced.

## Reproducibility audit

Scenario cycling, scenario seeds, observation preprocessing, action catalog, masks, architecture, reward transform, and hyperparameters were identical across AI-3C runs. All episodes followed the same profile/workflow order and TypeScript seed sequence.

The runs did not isolate weight initialization alone. The initialization seed was also passed to Python, NumPy, PyTorch, and MaskablePPO, controlling stochastic action sampling and minibatch shuffling. Initial and final parameter SHA-256 hashes are distinct and recorded in `parameter-hashes.csv`. No other uncontrolled TypeScript randomness was found.

Online return normalization is trajectory-dependent. AI-3C stored raw episode rewards and optimizer diagnostics but not the running normalization count/mean/variance. Exact historical normalized targets therefore cannot be reconstructed or compared.

## Common-state policy comparison

| Model pair | Physical-action agreement | Mean JS divergence | Probability L1 |
|---|---:|---:|---:|
| 410001 / 410002 | 88.4% | 0.00828 | 0.159 |
| 410001 / 410003 | 62.3% | 0.00142 | 0.055 |
| 410001 / 410004 | 70.2% | 0.00058 | 0.043 |
| 410001 / 410005 | 58.9% | 0.01245 | 0.181 |
| 410003 / 410004 | 85.5% | 0.00236 | 0.074 |

Small probability divergence can correspond to substantial deterministic-action disagreement because argmax acts on small score differences. Agreement alone also does not order policy quality: some poor-model distributions are numerically close to the good model while selecting different maxima.

## Tie analysis

Minimum-estimated-wait ties occurred in 4,143 of 7,200 states (57.5%). Exact equality was computed from the same decision-time estimated-wait feature used to construct SYSTEM candidates; SYSTEM choice itself came from the production strategy adapter.

- Independent workflow: 70% tie frequency.
- Partial workflow: 60%.
- Sequential workflow: 43%.
- Heterogeneous profile: 61%.
- Homogeneous profile: 54%.

| Stratum | Tie state | SYSTEM agreement | Minimum-wait selection | Mean top margin |
|---|---|---:|---:|---:|
| Good seeds | Yes | 55.9% | 86.9% | 0.0096 |
| Good seeds | No | 87.1% | 87.1% | 0.2198 |
| Poor seeds | Yes | 74.2% | 83.7% | 0.0145 |
| Poor seeds | No | 58.2% | 58.2% | 0.3211 |
| Intermediate seed | Yes | 88.9% | 91.1% | 0.0201 |
| Intermediate seed | No | 61.3% | 61.3% | 1.0061 |

Tie agreement does not track performance monotonically: poor models agree with SYSTEM more often inside ties than the good models as a group. Outside ties, where the minimum is unique, poor models choose it far less often. Seed 410003 selected the unique minimum only 50.5% of the time, versus 92.5% for seed 410001.

## Candidate ordering and deterministic argmax

The base diagnostic scenarios used one stable physical catalog signature across seeds, profiles, workflows, sources, and episodes. All checkpoints retain probability permutation equivariance.

When two candidate rows are exactly identical, all checkpoints assign equal probabilities and deterministic categorical argmax selects the lowest numeric valid index. Permuting the physical rows can therefore change the selected physical action under exact equality even though the probability distribution permutes correctly. This is deterministic tie behavior, not an equivariance failure.

## Counterfactual feasibility

Exact simulator snapshot/fork replay was not implemented. `ResearchEpisodeController` owns mutable patient maps, room queues and active work, event history, accumulated metrics, pending decisions, and materialized scenarios, but exposes no snapshot/restore contract. Adding and proving a deep state codec would be invasive and risky in a diagnostic-only phase.

Consequently, the tie analysis is observational. Separate episodes were not presented as counterfactual substitutes, and no causal claim is made about the downstream effect of choosing a different tied room.

## Training-dynamics audit

AI-3C retained initial and final checkpoints plus per-rollout scalar optimizer diagnostics. It did not retain intermediate policy checkpoints. Value loss, explained variance, KL, clipping, and gradient histories are plotted, but the exact rollout at which physical policies diverged cannot be reconstructed. No five-model retraining was performed.

## Root-cause evidence matrix

| Hypothesis | Classification | Evidence |
|---|---|---|
| H1: Tie-breaking explains most bifurcation | **NOT SUPPORTED** | Tie agreement does not track performance; strong good/poor separation persists outside ties. |
| H2: Poor models choose higher-wait candidates outside ties | **SUPPORTED** | Good outside-tie minimum rates were 92.5% and 81.6%; poor rates were 50.5% and 65.8%. |
| H3: Deterministic argmax amplifies small differences | **SUPPORTED** | Tie margins were 0.004–0.025; low JS divergence still produced large action disagreement; exact equality resolves by numeric index. |
| H4: Scenario order or RNG coupling creates bias | **INCONCLUSIVE** | Scenario order is identical, but initialization, sampling, and minibatch RNG are coupled. |
| H5: Normalization creates materially different targets | **INCONCLUSIVE** | It is trajectory-dependent, but historical running statistics were not persisted. |
| H6: Candidate features omit information needed for consequential ties | **INCONCLUSIVE** | Tie preferences do not explain quality and exact counterfactual replay is unavailable. |
| H7: Budget is insufficient for robust convergence | **INCONCLUSIVE** | Actors bifurcate at 10,240 steps, but no longer-budget control was run. |

## Recommended Phase AI-3D.2 experiments

No stabilization was implemented here. A separately approved phase should use a small factorial diagnostic design that independently fixes initialization, action-sampling RNG, and minibatch-shuffle RNG; persist normalization statistics and intermediate checkpoints; and compare deterministic versus stochastic validation from identical common states. A snapshot/fork feature should be a separate, parity-first engineering task if causal tie experiments remain necessary.

Do not proceed to frozen evaluation from this phase. The primary supported behavioral failure is selection of higher-wait candidates outside ties, while the training mechanism causing that failure remains unresolved.

## Regression and isolation

TypeScript typecheck, ESLint, research-routing tests, complete backend regression, Python tests, Gymnasium checks, and the frozen SYSTEM-only parity matrix were executed. Production routing, Prisma, benchmark algorithms, event timing, queue order, service durations, workflow semantics, rewards, normalization behavior, and metrics remain unchanged.
