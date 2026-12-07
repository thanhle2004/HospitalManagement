# Phase AI-5C.1 — Corrected Short-Horizon Queue-Area Experiment

## Verdict

**SHORT-HORIZON TARGET WEAK**

The corrected experiment passed every completeness and replay gate, but short-horizon physical queue area was too sparse and inconsistent to justify supervised policy learning. The 1200-second target showed a modest ranking signal; its uncertainty included no association, and behavior varied materially by workflow, timing, allocation, and congestion.

## Root cause and corrected protocol

AI-5C budgeted four branches per snapshot and omitted the mandatory duplicate SYSTEM parity branch. The corrected strict maximum was frozen as:

`48 scenarios × 4 snapshots × (1 baseline + 1 parity + 3 alternatives) = 960 replay branches`.

Snapshot discovery was separately bounded at 48 full scenario traversals. Retries were prohibited. The independent seeds `5400001–5400048` were frozen before execution and exclude AI-5C v1, the reserved AI-4C.2 holdout, and final benchmark seeds. Configuration SHA-256: `df5cfb923a8159f14efb87951c9a86daf23be854790e5a1590a93c9d47b5d994`.

## Completeness and integrity

- Scenarios: 48 / 48
- Snapshots: 177
- Candidate records: 602, including 425 alternatives
- Branches: 779 / 960 maximum
- Branch accounting: 177 baseline + 177 parity + 425 alternatives
- Retries, failed/discarded invocations, invalid actions, missing records, prohibited overlaps: zero
- Exact duplicate SYSTEM replay parity: PASS
- Configuration checksum and completeness gate: PASS

The passive queue observer integrates queued patients across all physical rooms over event intervals. Analytical tests verified horizon clipping, simultaneous events, empty queues, early completion, existing queued patients, and exact reconciliation with authoritative full-episode waiting totals. Production timing, metrics, rewards, queue semantics, and routing were unchanged.

## Pooled results

| Horizon | Spearman (scenario-cluster 95% CI) | Pairwise accuracy (95% CI) | Top-action agreement | Exact queue-area ties |
|---|---:|---:|---:|---:|
| 300 s | -0.014 (-0.151, 0.132) | 0.491 (0.385, 0.590) | 0.316 | 77.2% |
| 600 s | 0.014 (-0.127, 0.157) | 0.503 (0.412, 0.592) | 0.311 | 72.4% |
| 1200 s | 0.130 (-0.008, 0.263) | 0.579 (0.517, 0.643) | 0.367 | 60.1% |

The 300- and 600-second targets were effectively uninformative. The 1200-second horizon crossed the predeclared weak-signal pairwise threshold, but its correlation interval included zero and it failed the support thresholds. Full-horizon coverage remained 99.5%, 99.3%, and 98.6%, respectively.

Stratification exposed instability. At 1200 seconds, early decisions reached 0.731 pairwise accuracy and partial workflows 0.647, while high-congestion decisions were 0.250 with 91.9% exact ties. Balanced allocation reached 0.593 versus 0.553 for uneven allocation. These are descriptive subgroup results, not independently powered discoveries.

## P95 and retrospective oracle

The retrospective queue-area oracle changed the initial SYSTEM action in 46.3%, 50.3%, and 54.8% of snapshots. Its final mean-wait changes were only -0.13%, -0.14%, and -0.30%. Final P95 changed by +0.65%, +0.88%, and +1.00%. Final mean wait degraded on 24.3%, 26.6%, and 24.3% of snapshots.

The oracle uses realized future counterfactual outcomes and is not deployable. Its small pooled opportunity and frequent per-snapshot degradation reinforce the weak verdict. Three horizons were analyzed as descriptive co-primary diagnostics; selecting 1200 seconds solely because it had the best point estimate would ignore multiplicity and subgroup instability.

## Historical-target comparison and AI-5D assessment

Longer horizons reduced queue-area exact ties, but did not establish a robust relationship with final mean wait. Outcome-label association does not demonstrate prediction from observable state. This phase tested target usefulness only; observable-state predictability, learned-policy safety, and closed-loop improvement remain untested.

AI-5D is **not recommended**. The next step should be targeted mechanism analysis—especially why high-congestion and middle/late decisions produce sparse or contradictory queue-area effects—before any further model training.

No model was trained, no policy was deployed, and Phase AI-5D was not started.
