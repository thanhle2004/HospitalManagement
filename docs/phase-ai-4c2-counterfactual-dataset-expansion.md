# Phase AI-4C.2 — Counterfactual Dataset Expansion and Coverage Validation

## Verdict

**DATASET READY.** The expanded training and validation dataset was generated successfully. Replay, leakage, split-isolation, feature-compatibility, resume, and metric-integrity gates passed. Independent scenario coverage increased materially, and the 40-scenario future holdout remains untouched.

## Design and split isolation

The versioned configuration predeclares:

- 120 training scenarios: seeds 5000001–5000120.
- 40 validation scenarios: seeds 5001001–5001040.
- 40 untouched future holdout scenarios: seeds 5002001–5002040.

Every seed is assigned to one factorial workflow/profile/allocation configuration and exactly one split. The sets are disjoint from frozen seeds, AI-4B diagnostics, AI-4C train/validation/opened holdout, and AI-4C closed-loop validation seeds.

The holdout was recorded in `untouched-holdout-reservation.json` but was not simulated. No holdout snapshot, label, outcome, shard, or summary exists.

## Sampling design

Fixed decision ordinals were replaced by label-independent online stratification.

- Progress uses the currently arrived-patient fraction: Early < 0.34, Middle < 0.67, Late otherwise.
- Congestion uses current queued patients per room: Low = 0, Medium = (0, 0.5], High > 0.5.
- The first qualifying decision in every observed progress × congestion cell is retained.
- Remaining capacity is filled deterministically by a seed-derived hash order.
- At most six snapshots are selected per scenario.
- SYSTEM and up to four stable-order alternatives are stored per snapshot.
- Snapshot selection completes before any counterfactual outcome is evaluated.

No final episode duration, future event, label, or branch outcome affects sampling. The configured patient count is used only as a sampling denominator and is not exposed as future state to model features.

## Pilot gate

The declared first 20 training scenarios passed:

| Measurement | Result |
|---|---:|
| Contributing scenarios | 20/20 |
| Snapshots | 99 |
| Records | 367 |
| Branch executions | 466 / 720 budget |
| Wall-clock time | 5.02 s |
| Mean runtime per scenario | 246 ms |
| Mean runtime per snapshot | 49.8 ms |
| Mean runtime per branch | 10.6 ms |
| Peak RSS | 290 MB |
| Replay parity | PASS |

Sampling, leakage, runtime, memory, and parity were within the frozen pilot limits, so full generation proceeded without changing the design.

## Final dataset

| Split | Scenarios | Contributing | Snapshots | Records |
|---|---:|---:|---:|---:|
| Training | 120 | 120 | 627 | 2,287 |
| Validation | 40 | 40 | 210 | 786 |
| Total | 160 | 160 | 837 | 3,073 |

The records contain 837 SYSTEM zero-delta rows and 2,236 alternative comparisons. Among alternatives, 898 improved final average waiting, 1,094 degraded it, and 244 tied. No class balancing or outcome-based removal was performed.

Full generation used 3,910 branch executions, approximately 41 seconds of orchestration wall time, 486 MB peak RSS, and about 20.5 MB of artifacts.

## Coverage validation

Unique snapshot coverage:

| Stratum | Snapshots | Records |
|---|---:|---:|
| Early | 203 | 776 |
| Middle | 256 | 1,046 |
| Late | 378 | 1,251 |
| Low congestion | 258 | 985 |
| Medium congestion | 353 | 1,244 |
| High congestion | 226 | 844 |

Workflow coverage includes 56 Independent, 52 Sequential, and 52 Partial scenario clusters. Homogeneous and Heterogeneous profiles each contain 80 scenarios. Every room-allocation and workflow/profile cell is represented.

Action coverage includes 754 room-only rows, 1,482 step-and-room rows, and 837 SYSTEM rows. Pure step-only changes remain physically impossible because rooms are service-specific. The dataset includes tied minimums, unique minimums, non-minimum actions, and 1,136 higher-immediate-ETA records.

Compared with the AI-4C training-plus-validation data:

| Coverage unit | v1 | v2 | Increase |
|---|---:|---:|---:|
| Independent scenarios | 25 | 160 | 6.4× |
| Unique snapshots | 68 | 837 | 12.3× |
| Records | 299 | 3,073 | 10.3× |

![Scenario coverage](../research_rl/artifacts/counterfactual-learning-v2/scenario-coverage-v1-v2.svg)

![Progress coverage](../research_rl/artifacts/counterfactual-learning-v2/progress-coverage.svg)

## Scenario-aware statistics

Across 160 scenario clusters:

- Candidate-weighted improvement frequency: 29.2%, including SYSTEM rows.
- Scenario-weighted improvement frequency: 25.4%.
- Scenario-bootstrap 95% interval: 22.6%–28.3%.
- Scenario-level mean delta: +0.428 seconds.
- Scenario-bootstrap 95% interval for mean delta: −0.440 to +1.233 seconds.
- Label median: 0 seconds.
- 5th–95th percentile: −16.848 to +17.980 seconds.
- Range: −74.080 to +60.940 seconds.
- Exact-zero records: 1,081; within ±1 second: 1,340.

These data improve precision and contextual coverage but do not prove learnability or routing superiority.

## Feature compatibility and leakage

Every record contains compatible F0, F1, and F2 inputs:

- F0: unchanged CandidateObservationV2 global, candidate, SYSTEM-candidate, and valid-set-mean features.
- F1: nine legitimate queue/workload features.
- F2: eight legitimate DAG/patient-progress features.

All records use one stable feature-schema hash. Raw arbitrary physical IDs remain diagnostic metadata rather than predictive inputs. Actual service completion timestamps, realized future durations, future arrivals, future queues, and outcomes are excluded from inputs. Observation schema v2 was not modified.

## Integrity and reproducibility

Automated checks passed for duplicate identities, masks, provenance, finite values, branch validity, completed counts, exact paired deltas, feature lengths, split isolation, historical/frozen overlap, and accidental holdout generation.

The simulator's average waiting denominator is the number of completed service waits, not completed patients. Therefore the verified identity is:

`delta total waiting = waitingObservationCount × delta average waiting`.

The generator writes one atomic scenario shard at a time. The pilot-to-full transition exercised run-level resume. A subsequent no-op full rerun skipped all completed shards, introduced no duplicates, and reproduced the merged train/validation data and scenario manifests byte-for-byte. First-run wall-clock metadata is retained rather than overwritten by no-op resume timing.

## Remaining coverage limitations

- SYSTEM zero rows and exact ties remain numerous; they are retained because they are legitimate labels.
- Sequential scenarios expose fewer joint choices and consequently fewer records per scenario.
- Only four alternatives are retained per snapshot, so large action sets are bounded rather than exhaustive.
- The scenario-level mean delta interval crosses zero; dataset readiness does not imply an advantageous learned policy.
- The future holdout cannot assess these limitations until a Phase AI-4C.3 model and decision rule are frozen.

## Recommendation

Proceed, when explicitly authorized, to **Phase AI-4C.3 — Candidate Value Learning v2** using only the new training and validation datasets for development. Freeze the model, feature choice, and threshold before generating or evaluating the reserved holdout.

## Isolation confirmation

Production routing, SYSTEM semantics, Prisma, benchmark algorithms, simulator timing, queues, event ordering, workflow DAG behavior, rewards, metrics, observation schema v2, Candidate-Aware PPO, and the existing Candidate Value Model remain unchanged. No model training, closed-loop AI evaluation, frozen PPO evaluation, frozen benchmark execution, holdout simulation, AI-4C.3, or AI-4D work was performed.
