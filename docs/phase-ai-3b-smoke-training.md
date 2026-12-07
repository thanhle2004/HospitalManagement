# Phase AI-3B — MaskablePPO Smoke Training

Date: 2026-10-12

## Execution result

The requested CPU smoke run completed. The 10,000-timestep request produced 10,240 actual timesteps because Stable-Baselines3 completes whole 512-step rollouts. Twenty episodes completed, no invalid actions occurred, and wall-clock training time was 76.82 seconds. This establishes execution feasibility, not learning quality.

Configuration: MaskablePPO, MlpPolicy, learning rate 3e-4, gamma 0.99, n_steps 512, batch size 64, entropy coefficient 0.01, one environment, CPU. Training scenarios cycled deterministically over all six profile/workflow conditions using the AI-3A training seed range. Validation used only seeds 32000001–32000003. Frozen seeds 20261001–20261030 were not used.

## Preprocessing v1

The Phase AI-2 observation schema remains unchanged. A deterministic wrapper scales time, queue, workload, dependency-count, lifecycle, capacity, and duration fields; binary/presence masks remain unchanged. Arbitrary step/room ordinal identifiers are zeroed because row position already preserves identity. Parameters are saved beside the model and no learned statistics are updated during validation.

## Diagnostics

- Mean training episode reward: -1,443,522.25.
- Rollout mean reward moved from -783,326 at 512 steps to -1,443,522 at 10,240 steps; it did not improve.
- Final policy-gradient loss: approximately -2.14e-5.
- Final value loss: approximately 1.14e9; other rollouts reached roughly 7.3e9.
- Final entropy loss: -1.095.
- Approximate KL remained essentially zero and clip fraction remained zero.
- Explained variance stayed around zero.

These diagnostics show that training executed stably but did not produce a convincing learning signal. Value fitting is poor and policy updates are negligible. The deterministic action distribution is concentrated on a small set of indices and exhibits a strong tie/action-order preference.

## Validation

Means below use three paired validation seeds per condition. Waiting and LOS are seconds. This is a smoke comparison only, not a statistical or final evaluation.

| Profile | Workflow | Policy | Avg wait | P95 wait | Avg LOS | Throughput/h | Utilization |
|---|---|---|---:|---:|---:|---:|---:|
| Homogeneous | Independent | PPO | 3021.4 | 21357.7 | 16610.7 | 11.22 | 46.86% |
|  |  | Random | 1518.9 | 8053.3 | 9098.4 | 20.62 | 86.13% |
|  |  | SYSTEM | 1383.1 | 8927.7 | 8419.7 | 22.97 | 95.94% |
| Homogeneous | Sequential | PPO | 3016.1 | 21456.0 | 16584.5 | 11.13 | 46.50% |
|  |  | Random | 1824.3 | 10241.0 | 10625.6 | 17.68 | 73.86% |
|  |  | SYSTEM | 1515.7 | 10301.0 | 9082.6 | 20.80 | 86.87% |
| Homogeneous | Partial | PPO | 3033.8 | 21456.0 | 16673.0 | 11.11 | 46.43% |
|  |  | Random | 1751.6 | 9480.3 | 10262.1 | 18.64 | 77.87% |
|  |  | SYSTEM | 1464.1 | 9682.3 | 8824.6 | 21.10 | 88.14% |
| Heterogeneous | Independent | PPO | 8514.2 | 28312.7 | 45042.1 | 3.96 | 27.21% |
|  |  | Random | 4326.7 | 22700.7 | 24104.6 | 6.97 | 47.84% |
|  |  | SYSTEM | 4122.5 | 14037.7 | 23083.6 | 7.59 | 52.08% |
| Heterogeneous | Sequential | PPO | 8878.1 | 27264.7 | 46861.6 | 3.88 | 26.66% |
|  |  | Random | 4495.9 | 14727.0 | 24950.2 | 7.18 | 49.27% |
|  |  | SYSTEM | 4337.5 | 13390.0 | 24158.3 | 7.54 | 51.72% |
| Heterogeneous | Partial | PPO | 8866.7 | 41675.3 | 46804.3 | 3.88 | 26.65% |
|  |  | Random | 4468.7 | 19010.3 | 24814.4 | 7.09 | 48.66% |
|  |  | SYSTEM | 4261.2 | 13901.3 | 23777.1 | 7.71 | 52.92% |

PPO completed all patients with zero invalid actions, but had worse mean waiting, LOS, throughput, utilization, and reward than both baselines in every condition. PPO-minus-Random mean-wait differences ranged from +1,191.8 to +4,398.0 seconds; PPO-minus-SYSTEM ranged from +1,500.4 to +4,605.4 seconds.

## Reproducibility and artifacts

Initial and final checkpoints, preprocessing parameters, configuration snapshot, SB3 CSV/JSON logs, validation records, paired summaries, and the learning curve are stored under `research_rl/artifacts/smoke-v1`. The final checkpoint was reloaded in a fresh inference object. Repeated deterministic inference produced exact actions, observations, rewards, termination, and final metrics.

## Conclusions and readiness

- Training completed: **yes**.
- Learned a demonstrably non-random useful policy: **no evidence**.
- Outperformed RandomValid: **no**.
- Outperformed SYSTEM: **no**.
- Reward exploitation: no invalid or incomplete behavior, but the policy collapsed toward deterministic action-order/tie preferences.

Phase AI-3C final-scale evaluation readiness is **FAIL**. The environment and harness are operational, but the policy is not a credible candidate for final comparison. A subsequent learning-focused phase should first address reward/value scaling, verify advantage magnitudes, and test whether a smaller policy-facing action representation or improved categorical feature treatment reduces deterministic index bias. Frozen evaluation seeds must remain untouched until a model-selection process is completed on training and validation ranges.
