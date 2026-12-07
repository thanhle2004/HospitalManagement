# Phase AI-3D.2 — Controlled Training Stabilization

## Verdict

**FAIL — training remains unstable.** Stage A established valid, passive instrumentation, but the only full-budget treatment executed, S1 lower learning rate, did not improve robust multi-seed performance. This is a negative research result, not a production model recommendation.

No PPO policy was evaluated on frozen seeds `20261001–20261030`, selected for deployment, or integrated into production routing.

## Scope and experimental design

The versioned design is `research_rl/stabilization-config.v1.json`. The full-run budget was fixed before Stage B at ten models:

- Control: five learner configurations, 10,240 timesteps each, learning rate `0.0003`.
- S1: the same five conceptual learner configurations and scenario schedule, 10,240 timesteps each, learning rate `0.0001`.
- Unchanged: Candidate-Aware architecture, observation schema v2, action masking, reward semantics, return normalization, entropy coefficient, PPO rollout/batch settings, scenario distribution, and TypeScript simulator.
- Additional diagnostic compute: three short 1,024-timestep one-factor RNG perturbations. These are not full training runs.
- Not executed: S2 entropy, S3 extended budget, and S4 update stability. Adding them would exceed the declared full-run budget and S1 supplied no justification for silently expanding it.
- Recorded wall-clock training time for the ten full runs was 2,883.1 seconds (1,324.5 seconds control; 1,558.5 seconds S1), excluding validation and the short Stage A/RNG diagnostic runs.

Training, diagnostic, validation, and frozen seed groups are pairwise disjoint.

## Stage A instrumentation

Stage A passed every gate.

| Check | Result |
|---|---:|
| Complete manifest and frozen-seed isolation | PASS |
| 512-step intermediate checkpoints | PASS |
| Model and optimizer reload | PASS |
| Normalization state save/reload | PASS |
| Common-state probe reproducibility | PASS |
| Diagnostic RNG preservation | PASS |
| Instrumented versus plain final policy hash | bit-identical |
| Instrumented versus plain scenario/reward trajectory | identical |
| Invalid actions | 0 |
| Measured instrumentation overhead | 10.09% |

Each rollout checkpoint contains a resumable SB3 archive (including optimizer state), inference-only policy parameters, timestep and rollout metadata, RNG state, normalization state/statistics, run configuration, and Git revision metadata. Writes use temporary files followed by atomic replacement where practical. Exact trajectory resume is deliberately **not claimed** because continuation equivalence was not tested end to end.

### Normalization semantics

The transform is the existing A3 implementation, not `VecNormalize`: it maintains Welford count/mean/sample variance over the online trace `R_t = 0.99 R_(t-1) + reward_t`, then emits `reward / sqrt(sample_variance + 1e-8)`. It does not subtract the running mean and does not clip. Instrumentation records raw rewards, normalized rewards, online discounted returns, episode returns, count, mean, variance, and finite-value checks without changing the transform.

### RNG audit and limitations

- `initialization_seed` is passed to the SB3 constructor and therefore controls Python, NumPy, and PyTorch during model creation.
- After construction, `learner_sampling_seed` reseeds Python and PyTorch; masked categorical sampling uses the PyTorch CPU global stream.
- After construction, `minibatch_seed` reseeds NumPy; installed `MaskableDictRolloutBuffer.get` uses `np.random.permutation`.
- Scenario randomness remains explicit in the TypeScript simulator seed schedule.
- CUDA is not used.

This is genuine phase-separated control, but not independent library-injected `Generator` objects. PyTorch operations during optimization share the learner-sampling global stream, and all NumPy consumers during learning share the minibatch global stream. Full causal RNG independence is therefore not claimed.

The short ablation behaved consistently with these controls: changing initialization changed initial and final hashes and reward trajectories; changing sampling preserved the initial hash but changed the final hash and trajectory; changing minibatch order preserved the initial hash and the short-run raw reward trajectory but changed the final hash. These observations establish sensitivity, not a factorial causal estimate.

## Deterministic versus stochastic inference

Five historical AI-3C checkpoints were evaluated on identical non-frozen scenarios. Stochastic actions used two separate evaluation-action seeds and exact masked policy sampling.

| Historical seed | Deterministic mean wait | Stochastic mean wait | Direction |
|---:|---:|---:|---|
| 410001 | 2,881.2 s | 3,006.0 s | worse |
| 410002 | 2,918.6 s | 3,067.4 s | worse |
| 410003 | 4,639.1 s | 3,082.8 s | better |
| 410004 | 4,445.6 s | 3,024.7 s | better |
| 410005 | 3,717.3 s | 2,966.0 s | better |

Stochastic inference compressed between-checkpoint performance differences, especially for poor deterministic checkpoints, but it was not uniformly better. It is therefore a diagnostic result, not a deployment recommendation.

## Stage B results

Deterministic validation used six ID conditions with three paired scenario seeds and the established 15 OOD variants with two paired scenario seeds. Learner seed is the statistical unit for between-training-run summaries.

| Group | Distribution | Mean wait | Seed SD | Median | Best seed | Worst seed |
|---|---|---:|---:|---:|---:|---:|
| Control | ID | 3,580.4 s | 1,443.5 s | 2,883.2 s | 2,852.1 s | 6,153.0 s |
| S1 lower LR | ID | 4,233.6 s | 1,380.9 s | 4,568.9 s | 2,853.5 s | 6,072.8 s |
| Control | OOD | 6,147.8 s | 1,971.6 s | 5,209.5 s | 5,181.2 s | 9,666.6 s |
| S1 lower LR | OOD | 6,957.6 s | 1,859.1 s | 7,275.9 s | 5,179.5 s | 9,618.3 s |

S1 slightly reduced seed SD and slightly improved the worst seed, but its ID mean worsened by 653.1 seconds and its OOD mean worsened by 809.8 seconds. Its median also deteriorated sharply. That trade is not robust improvement.

The instrumented control's 3,580.4-second ID mean is directionally better than the historical AI-3C five-model result (3,686.6 seconds in its original report), but the validation seeds and separated RNG manifest differ, so this is not a bit-identical replication or evidence of a treatment effect.

Against SYSTEM, control PPO's learner-seed mean paired ID difference was +730.4 seconds; S1's was +1,383.6 seconds. Against RandomValid, the corresponding differences were +519.7 seconds and +1,172.8 seconds. These comparisons are exploratory validation evidence and do not establish final performance on frozen data.

All evaluated models completed all patients and produced zero invalid actions.

### Common-state behavior and divergence

All 200 intermediate checkpoints were evaluated on the same 60 Stage A states without sampling an action or advancing caller RNG.

- Final control unique-minimum selection ranged from 0.0% to 94.1%; S1 also ranged from 0.0% to 94.1%.
- The poor control seed L4 selected a unique minimum on 0.0% of eligible probe states and had 6,153.0 seconds ID mean waiting.
- Good control seeds L2 and L5 selected unique minima on 94.1% and 88.2% of eligible states and had 2,852.1 and 2,861.8 seconds ID mean waiting.
- The good-versus-poor probe gap is already observable at the first saved checkpoint (512 timesteps), but changes sign at some early checkpoints and becomes persistent only later. Resolution is 512 timesteps, so this is not an exact divergence time or causal proof.
- Actor, critic, shared-encoder changes, entropy, score margin, explained variance, value loss, approximate KL, clip fraction, and gradient norms are recorded per rollout in the machine-readable dynamics artifacts.

The combined evidence strengthens the AI-3D.1 conclusion: unstable deterministic routing is associated with learned preference for uniquely higher-wait candidates. Initialization and sampled trajectories affect that outcome early. Merely lowering the learning rate does not prevent the bifurcation.

## Treatment classification

| Treatment | Classification | Reason |
|---|---|---|
| S1 lower learning rate (`0.0001`) | **NO CLEAR IMPROVEMENT** | Slightly lower SD/worst seed, but materially worse ID mean, median, paired baseline differences, and OOD mean |
| S2 alternative entropy | Not executed | Outside fixed ten-run budget |
| S3 30,720 timesteps | Not executed | Learning evidence did not justify tripling compute within this phase |
| S4 update hyperparameter | Not executed | No single update change was justified strongly enough to replace higher-priority work |

## Recommendation and readiness

Retain the original `0.0003` control only as the next research baseline; reject S1 as a stabilization recommendation. Do not deploy either configuration. A future phase should predefine and separately budget a targeted intervention motivated by the early policy bifurcation, while preserving independent learner-seed evaluation and intermediate probes.

The readiness verdict is **FAIL** because no reproducibly robust training procedure was established. Stage A instrumentation itself is ready for reuse.

## Artifacts

All new outputs are under `research_rl/artifacts/stabilization-v1/`:

- `experiment-config.json`, `stage-a/rng-audit.json`, `stage-a/gate-results.json`
- `training/{CONTROL,S1_LOWER_LR}/{L1..L5}/` with 20 rollout checkpoints per model
- `training/RNG_ABLATION/`, `rng-ablation-results.json`, `training-runs.json`
- `deterministic-stochastic-validation.csv` and `deterministic-stochastic-summary.json`
- `validation.csv`, `validation.json`
- `checkpoint-probes.csv`, `training-dynamics.csv`
- `seed-summary.csv`, `paired-differences.csv`, `action-summary.csv`, `divergence-summary.csv`, `statistical-summary.json`
- `minimum-wait-over-training.svg`, `policy-divergence-over-training.svg`, `optimizer-dynamics.svg`

## Isolation

This phase added research-only Python/configuration, artifacts, tests, and this report. It did not modify `RoutingEngineService`, `MinEstimatedWaitingTimeStrategy`, Prisma schema/migrations, benchmark algorithms, simulator workflow/event/queue/duration/metric semantics, observation schema v2, reward semantics, or production routing behavior.
