# Phase AI-5C — Short-Horizon Queue-Area Opportunity Analysis

## Verdict

**EXPERIMENT FAILED**

The frozen design's replay-branch budget was exhausted after 47 of 48 scenarios. Exactly 768 branches and 176 snapshots were committed atomically; seed `5300048` was not committed. Per the predeclared stop conditions, the budget was not enlarged and incomplete outcome data were not analyzed. No conclusion about short-horizon target support is valid from this run.

## Frozen design and measurement

The experiment used 48 new seeds (`5300001`–`5300048`), four per workflow/profile/allocation factorial cell, 20 patients, at most four snapshots per scenario, SYSTEM plus at most three alternatives, and horizons of 300, 600, and 1200 seconds. Frozen and reserved seed ranges were excluded.

`J_H` is the integral of the sum of physical room-queue lengths from immediately after the candidate action is enqueued until the horizon boundary. Active service does not count. Room queues add linearly. Zero-duration simultaneous-event intervals add zero. Intervals crossing a boundary are clipped exactly. If an episode ends early, integration stops and observed duration/full-coverage are reported explicitly.

The research controller received only a passive interval observer. Scheduling, rewards, queue ordering, duration generation, metrics, observations, and production routing were not changed. Analytical tests cover boundary clipping, additive waiting counts, simultaneous events, empty queues, early completion, and exact full-episode reconciliation with the authoritative sum of physical waiting observations.

## Integrity outcome

- Completed scenarios: 47 / 48
- Completed snapshots: 176
- Completed branches: 768 / 768
- Missing scenario: `5300048`
- Completed-shard deterministic replay parity: PASS
- Full experiment completeness: FAIL
- Statistical analysis and oracle interpretation: intentionally not performed
- AI-5D recommendation: correct and re-freeze the experiment design before drawing conclusions

The budget defect arose because duplicate SYSTEM replay checks also consumed full branches; the maximum assumed only the candidate branches. Changing that interpretation after outcomes existed would violate the frozen design.

## Artifacts

Artifacts are under `research_rl/artifacts/short-horizon-queue-area-v1/`. Partial outputs are explicitly named `.partial`; they must not be mistaken for a completed dataset. The directory contains the frozen configuration snapshot, 47 atomic scenario shards, partial scenario/snapshot manifests, partial raw records, replay integrity evidence, and reproducibility metadata.

## Scope confirmation

No AI model was trained, no learned or heuristic policy was deployed, no frozen final-evaluation seed or reserved AI-4C.2 holdout was used, and Phase AI-5D was not started. Production routing, Prisma, workflow semantics, simulator scheduling, waiting metrics, rewards, observation v2, Candidate-Aware PPO, and historical models remain unchanged.
