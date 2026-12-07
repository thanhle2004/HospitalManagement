# Pre-arrival routing comparison: Phase 0 methodology and feasibility

Date: 2026-11-01. Scope: repository inspection, archived-result arithmetic, and proposed Phase 1–7 protocol only. No simulator implementation, simulation, training, holdout generation, production change, commit or push is authorized by this document.

## Decision

**Conditional GO for implementing and validating a research-only benchmark after approval. NO-GO for efficacy execution now; hybrid feasibility remains INCONCLUSIVE — STOP.** The existing PA simulator is a strong foundation, but does not compare the five algorithms. Historical AI episodes are not lifecycle-equivalent. Qualification must resolve algorithm state, queue order, event order, metrics and split provenance before multi-seed execution.

This is a new algorithm-comparison question, not a repeat of PA's accounting A/B experiment. No Hybrid or AI policy is included. Production retains its existing SYSTEM selector and accounting.

## Architecture and evidence

Paths below are repository-relative; findings marked recorded were not independently rerun in this audit.

| Evidence | Finding | Applicability |
|---|---|---|
| `Backend/src/modules/routing/routing-engine.service.ts` | Transaction locks visit; global READY-step/eligible-room enumeration; active-assignment exclusion; atomic READY→ASSIGNED claim; WAITING assignment and QR token | Authoritative assignment contract |
| `Backend/src/modules/routing/repositories/visit-assignments.repository.ts` | waitingCount=WAITING+CHECKED_IN; inServiceCount=IN_PROGRESS; all three block another assignment | Authoritative accounting |
| `Backend/src/modules/check-in/check-in.service.ts` and queue repository | Valid unused/unexpired token and correct room/device required; successful scan consumes token and appends queue entry | No physical queue entry at assignment |
| `Backend/src/modules/doctor/doctor.service.ts`; visits service | CHECKED_IN→IN_PROGRESS→COMPLETED; release room, remove queue entry, resolve DAG and route remaining READY work | Single service per room and per visit |
| `Backend/src/modules/simulation/research-routing/research-episode.controller.ts` | Routing immediately enqueues; service sorts by READY timestamp then assignment sequence; observations use stable service IDs | Historical immediate-enqueue model, not QR lifecycle |
| `docs/benchmark-results/final-multiseed/raw-results.csv` | 900 archived rows; 30 matched homogeneous Sequential RR/SYSTEM pairs | Exposed historical evidence, not fresh holdout |
| `docs/benchmark-results/prearrival-research-v1/{audit.md,report.md}` | PA-1 separates commitments and queues; 1,800 runs across S0–S4, two SYSTEM accounting variants | Reusable lifecycle, not five-policy evidence |
| `prearrival-research-pa2/executive-summary.md` | Recorded reanalysis: 1,080 S1–S3 runs; mean physical wait favors included/excluded commitments in 13/5 cells after Holm | Accounting effects depend on workflow/delay |
| `prearrival-research-pa3/executive-summary.md` | Recorded concentration, step-order and tail diagnostics; concentration does not imply uniformly better LOS | Mechanism associations, not mediation identification |
| `prearrival-research-pa4/executive-summary.md` | Recorded 10/30/60s sensitivity; all remain nominally overloaded; seeds reused | Cannot label 60s genuinely low load |
| `prearrival-research-pa5/{preregistration.md,executive-summary.md}` | Recorded 1,440 exploratory +4,320 confirmatory runs; 150/240/450/600s; 72 cells; exactly two SYSTEM variants | Independent accounting confirmation, not algorithm confirmation |
| `prearrival-research-pa6/{methodology.md,executive-summary.md,statistical-audit.md,limitations.md}` | Recorded provenance-aware 9,720 unique runs/4,860 pairs; holdout mean LOS favors included accounting in 65/72 cells, none favor exclusion | Do not sum repeated phase totals or infer universal superiority |
| `docs/phase-ai-3d2-training-stabilization.md`, `phase-ai-4c3-candidate-value-learning-v2.md` | Recorded unstable PPO; learned gate failed (34% degradation at best diagnostic threshold) | No reason to train a replacement model |
| `docs/phase-ai-5b-heuristic-routing-benchmark.md`, `phase-ai-6a-hospital-wide-lookahead.md` | Recorded deterministic improvements below 2% gate; confirmation stopped | Historical immediate-queue context only |
| `docs/benchmark-results/hybrid-research/hyb1-*.md` | Target lifecycle transfer not established; INCONCLUSIVE — STOP | Existing HYB restrictions retained |

PA-1–PA-6 call commitment-aware SYSTEM **A** and commitment-excluded SYSTEM **B**. The new requested arms are **A=historical immediate enqueue**, **B=pre-arrival with commitments**, **C=pre-arrival without commitments**. Always use full arm names in saved files to prevent reversal of interpretation.

## Historical result directly verified

Read-only arithmetic over raw CSV, pairing by seed/profile/workflow and requiring identical scenarioId:

- 900 rows; 30 homogeneous Sequential pairs.
- RR−SYSTEM mean step-wait difference: **−46.0194666667s**.
- Sample paired SD: **10.3574658721s**.
- Student-t(29) ordinary 95% CI: **[−49.8870079846, −42.1519253488]s**.

This corroborates HYB-1, not production transfer. The mutable benchmark config/summary are not immutable historical provenance. Current-source reproduction of every archived trajectory is unverified. The working tree already contains numerous modified/untracked research and application files; this audit preserves them.

## Reuse boundary

Reuse read-only: production SYSTEM selector and ties; historical DAG/service/room generator; keyed SeededRng; `prearrival-research/arrival-input.ts`; PA lifecycle, event records and replay ideas; paired-statistics and Holm implementation concepts; PA-3 concentration diagnostics. Existing reports supply definitions and cost anchors, not fresh outcomes.

Adapt in a new isolated research module: five-policy adapter with per-run state, physically observed baseline counts, independent routing RNG, stable RR keys, counterfactual shadow diagnostics without mutating policy state, per-room time integrals, P95 patient LOS export, run manifests, independent replay and broader invariance tests. Existing PA `choose()` constructs a stateless SYSTEM selector each call and evaluates an alternate selector; copying that pattern for stateful policies is unsafe.

Do not directly transfer: historical immediate-queue snapshots/labels, AI rewards/features missing commitments, READY-priority queues as FIFO, capped event traces as complete audit logs, exposed seeds as holdout, PA illustrative ±5% margins as HYB success gates, or two-policy PA results as five-algorithm rankings.

## Remaining uncertainties and limitations

The five-policy pre-arrival ranking, delayed RR benefit, stable low-load effects, and independent hybrid opportunity are unknown. No fresh tests or full archived event replay ran here. Earlier PA/AI validation claims remain recorded evidence. No broad checksum certification of all historical artifacts is made. Off-repository seed use cannot be excluded from this checkout alone.

Production permits manual queue changes and doctor selection; automatic FIFO is the requested controlled research assumption. Fixed staffing, valid successful QR, no expiry/no-shows/cancellation, mandatory steps and room-independent delays define a restricted parity envelope. Heterogeneous durations have 64% more total expected work; differences between profiles cannot be attributed solely to dispersion. Finite batches and full drain are not steady-state estimates.

See [lifecycle parity audit](lifecycle-parity-audit.md) and [experimental plan](experiment-design.md). Approval is requested only for isolated implementation and bounded validation; expensive execution requires a frozen protocol and successful validation.
