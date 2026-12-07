# Phase UI-AI-1 — AI Routing Lab

## Feature and boundaries

The separate Admin page `/admin/ai-routing-lab` provides Live Simulation, Models and Research History. `/admin/simulation` remains the Algorithm Benchmark. The sidebar adds one link without changing its existing routes. The Admin layout and existing HttpOnly-cookie API proxy are reused, as are Tailwind, shadcn components and React Query.

All patients are synthetic. The website runs inference only: training updates parameters; inference loads an existing checkpoint, freezes parameters, and selects actions. There is no training endpoint, Train button, online learning, production policy replacement, database migration or new research experiment. Historical research files are read rather than regenerated.

## Audit findings

Frontend uses Next.js App Router with an ADMIN AuthGuard and shared StaffShell. Existing benchmark forms use native Select/Input, Cards, Buttons and React Query; the lab follows these patterns and apiFetch. The same-origin backend proxy handles credentials, refresh, envelopes and mutation origin checks.

Backend uses NestJS with global authentication/permissions guards. BenchmarkController requires `simulation.manage` and SimulationEnabledGuard; the lab uses the identical rules. Simulator APIs are default-off: enable only in the existing dedicated simulation environment. The old database-backed orchestrator has room leases, cancellation and socket progress. The standalone benchmark is synchronous. The lab therefore isolates standalone research work in a child process with polling, retaining the authoritative ResearchEpisodeController instead of duplicating queue/workflow logic.

Existing research code includes observation v1 (1,249 values), v2 (8 global and 12 candidate features), stable step/room catalogs, masks of at most 4,096 actions, fixed preprocessing, the JSON-lines Python bridge, observable heuristics, snapshot replay and hospital lookahead. Reports AI-1 through AI-6A and their JSON artifacts were inspected. Checkpoints exist for initial PPO, candidate PPO and Candidate Value v1; existence alone does not establish operational compatibility. Candidate Value v2 failed its supervised gate; datasets, short-horizon objectives and retrospective oracles remain diagnostics. No historical seed manifest is executed by the lab.

## Architecture

```mermaid
flowchart LR
  A[Admin AI Routing Lab] --> B[Existing authenticated Next.js proxy]
  B --> C[NestJS research controller and capability registry]
  C --> D[One isolated paired simulation job]
  D --> E[Existing ResearchEpisodeController]
  D --> F[Frozen Python inference worker]
  F --> G[Allowlisted historical checkpoint]
  C --> H[Read-only reports and JSON evidence]
  D --> I[Bounded decisions and persisted result]
```

The job generates a scenario once and supplies independent clones to SYSTEM and the selected policy. Patient population, arrivals, DAGs, rooms and realized service durations are identical. Observations exclude unarrived patients, sampled future durations, future events and evaluation RNG. Lookahead uses its existing sanitized observable state and fixed independent planning stream.

Metrics come directly from ResearchEpisodeController: physical queue waiting, nearest-rank P95, LOS, completion throughput and mean room busy-time utilization. Completed service-wait observations are checked against the completed patient count and fixed five-service workflow. No metric definition is changed. Single runs are explicitly descriptive; no confidence interval or superiority claim is produced. Historical scenario-cluster intervals remain labeled as historical.

## API

All paths are under `/simulation/ai-routing-lab` and require the existing simulator authorization.

| Method | Path | Purpose |
|---|---|---|
| GET | `/policies` | Capability registry including runtime probes |
| GET | `/models` | Learned models only |
| GET | `/readiness` | Current capabilities, cached for 60 seconds |
| GET | `/history` | Reports, source paths, hashes and selected JSON artifacts |
| POST | `/runs` | Validate configuration and start one asynchronous paired job |
| GET | `/runs/:id` | Status, progress and reproducibility metadata |
| GET | `/runs/:id/results` | Final paired results without decision payload |
| GET | `/runs/:id/decisions?offset=0` | At most 20 bounded decision rows |
| POST | `/runs/:id/cancel` | Cancel active job; terminal calls are idempotent |

Inputs are strict Zod objects. The baseline is SYSTEM. Supported settings are 1–200 patients, three existing workflow types, two existing processing profiles, balanced two-room services or the historical uneven A1/B3/C1/D2/E1 allocation. Arbitrary checkpoint paths and Python commands are never accepted. Seeds must be integers in the dedicated 90000000–99999999 demonstration namespace, disjoint from frozen 20261001–20261030, AI-4C.2 reserved holdouts and AI-6A confirmation manifests.

## Capability registry

Every registry row includes ID, name, category, description, phase, training/checkpoint requirements, dependencies, availability and reason, research-only status, historical verdict, supported configurations, observation schema, normalization and action mapping. Readiness and historical validation are separate. Learned checkpoints are loaded and probed for deterministic masked output. Non-learned implementations complete a small closed-loop capability probe. Readiness is not a performance certification.

| ID | Category | Artifact / implementation | Historical status |
|---|---|---|---|
| INITIAL_PPO | A: learned | `research_rl/artifacts/smoke-v1/model-final.zip` | AI-3B failed final evaluation readiness |
| CANDIDATE_PPO | A: learned | `research_rl/artifacts/candidate-v2/model-final.zip` | Prototype promising; later procedure failed robust generalization gates |
| CANDIDATE_VALUE | A: learned | `research_rl/artifacts/counterfactual-learning-v1/candidate-value-model.pt` | Conservative v1 policy; later learning investigations did not justify replacement |
| RESIDUAL_WORKLOAD_ETA | B: non-learned | ObservableHeuristicPolicy | Below AI-5B practical improvement gate |
| PROJECTED_WORKLOAD | B: non-learned | ObservableHeuristicPolicy | Below AI-5B practical improvement gate |
| CONDITIONAL_RR_SYSTEM | B: non-learned | ObservableHeuristicPolicy | Below AI-5B practical improvement gate |
| LOOKAHEAD_2 | B: non-learned | HospitalLookaheadPlanner depth 2 | Below AI-6A practical improvement gate |
| LOOKAHEAD_3 | B: non-learned | HospitalLookaheadPlanner depth 3 | Below AI-6A practical improvement gate |

Category C, diagnostic only: counterfactual replay, candidate-value datasets, Candidate Value v2 failed selection, short-horizon queue-area target analyses, supervised validation diagnostics and the actual-future retrospective oracle. These are not selectable routing policies. Additional stabilization/generalization checkpoints are historical research evidence, not allowlisted lab models.

## Checkpoint compatibility and worker setup

`research_rl/lab_inference.py` is a dedicated inference-only JSON-lines worker, not a training module. Only the three fixed paths above are permitted. It loads once per worker; CPU deterministic inference and frozen parameters are enforced. Initial PPO uses historical `preprocess_v1` and its fixed scale manifest. Candidate PPO uses the existing CandidateAwarePolicy and padded v2 dictionary, without training-only reward normalization. Candidate Value v1 recreates its exact 8→16 / shared 12→16 / 64→32→1 Tanh architecture, strictly loads its state dictionary and applies its recorded conservative threshold to alternative candidates only. Its feature ordering is global, alternative, SYSTEM, valid-candidate mean; scores are seconds and the stored threshold is milliseconds.

Checks include architecture, observation/action dimensions, normalization manifests, feature widths, finite observations, aligned presence/validity masks, valid SYSTEM index, deterministic singleton/sparse-mask probes, output validity and SHA-256. Readiness may be Ready for Inference, Missing Checkpoint, Incompatible Schema, Missing Runtime Dependency or Failed Validation. Diagnostic Only is represented in history rather than execution. Missing recorded training values appear as unavailable; bounded tables read actual historical training CSVs.

Use an existing compatible Python environment or create an isolated one. From repository root in PowerShell:

```powershell
python -m venv .venv-ai-lab
.\.venv-ai-lab\Scripts\python.exe -m pip install -r research_rl/requirements.txt
$env:AI_LAB_PYTHON = (Resolve-Path '.venv-ai-lab/Scripts/python.exe').Path
```

Set AI_LAB_PYTHON in the shell that launches the backend. If no compatible interpreter/dependencies are available, the registry disables learned execution with the actual load/probe failure. No fallback is labeled as AI. During local verification the bundled interpreter initially lacked PyTorch, Gymnasium and sb3-contrib. These were successfully installed in the isolated workspace environment, with no training: torch 2.14.1+cpu, stable-baselines3/sb3-contrib 2.9.0, Gymnasium 1.4.0 and NumPy 2.5.4. Pytest 9.1.1 was added for existing research tests.

Each inference response has a 10-second timeout; startup has 60 seconds to accommodate cold Python imports. Capability probes run in the background and publish progressive readiness, so policy-list HTTP requests do not wait on model loading. The UI polls while readiness is pending. The parent permits one paired job and a 180-second total runtime. Cancellation, crashes, timeout and server shutdown terminate the job and its tracked Python child. Failed inference fails the run. The historical lookahead implementation contains a SYSTEM budget fallback; the lab treats this diagnostic as a failed run rather than publishing a substituted policy result. Progress and terminal states are persisted atomically under ignored `artifacts/ai-routing-lab`; interrupted persisted jobs are marked failed after restart. This concurrency lock is process-local: run one backend instance for the lab.

## Run locally

1. Use the existing project environment and database setup; set `SIMULATION_ENABLED=true` only for the dedicated simulation deployment. Set AI_LAB_PYTHON as above if learned inference is required.
2. In `Backend`, run `npm run start:dev` (the existing default API configuration applies).
3. In another shell in `Frontend`, run `npm run dev` (port 3001).
4. Sign in using the existing Admin account with `simulation.manage`.
5. Open `http://localhost:3001/admin/ai-routing-lab` and wait for capability checks. Select an available research policy, configure a demonstration seed and start. Cancel is available during execution.
6. Review descriptive paired metrics, the reproducibility record, decision samples, Models, and source-backed Research History.

## Decision Explorer and reproducibility

The first 100 decisions in each trajectory are retained (200 total), paged in groups of 20. Each row contains simulation time, synthetic patient ID, READY steps, eligible room/action pairs and estimated waiting seconds, chosen action, SYSTEM on that exact state, agreement, mask status and learned inference latency. Actual SYSTEM trajectory rows are separate. A counterfactual SYSTEM choice on the research state is never represented as a decision from the independently evolved SYSTEM trajectory.

Records include run ID, execution timestamp, seed, patient count, workflow/profile/allocation, exact rooms, scenario SHA-256, policy/version, checkpoint ID/hash, deterministic inference mode, simulation/metric versions, terminal status, invalid-action count, full metrics and sampled logs. Timing values vary with host load; deterministic replay compares actions and simulation outcomes rather than wall time. The standalone verification command uses only dedicated demonstration seeds:

```powershell
cd Backend
npx ts-node --transpile-only scripts/verify-ai-routing-lab.ts
```

It verifies available policies with real paired execution and repeated actions/metrics, checkpoint hashes before/after, async worker completion, cancellation and concurrency. It writes ignored `artifacts/ai-routing-lab-verification/verification.json` and does not execute training or historical experiment entry points.

## Research History sources

The API reads all actual `docs/phase-ai-*.md` reports, with relative identifiers and SHA-256. Phase AI-1 covers isolated routing; AI-2 encoding/masking/reward/bridge; AI-3 smoke/reward normalization/candidate PPO/generalization/stabilization; AI-4 counterfactual replay/value learning/dataset expansion/supervised failure; AI-5 observable heuristics, failed and corrected queue-area diagnostics; AI-6A lookahead and retrospective oracle. Existing failed experiments remain visible.

Selected JSON evidence includes model training summaries, Candidate Value v2 selection, and AI-6A development analysis/integrity/manifest, confirmation manifest/status and selection decision. The verified source findings are 24 paired development scenarios, 72 runs, and mean waiting change −0.35085603011818906% for both lookaheads. Both fall below the 2% practical threshold. No confirmation was authorized; 36 confirmation scenarios remain untouched. The historical verdict is **NO LOOKAHEAD IMPROVEMENT**. The oracle uses actual future realizations and is not deployable. These historical results do not make the website demonstrations independent confirmation.

Research concluded that the evaluated approaches did not justify replacing SYSTEM under evaluated conditions. This does not establish that SYSTEM is globally optimal or that AI cannot outperform deterministic routing generally.

## Verification and limitations

Verification outcomes are recorded below after execution. New backend cases cover strict inputs/reserved-seed rejection, registry classification/readiness, real non-learned closed loops, SYSTEM parity over workflow types, paired scenario hashes, invalid action rejection, inference failure without substitution, cancellation, authorization metadata and historical artifact truth. Python contract tests cover masks, shape/finite values, candidate identity and deterministic probe failures. Playwright UI contract tests cover navigation/tabs/policy selection/unavailability, start/progress/cancel/results/errors and Decision Explorer, using explicit test fixtures; these are separate from real backend execution.

No database-backed production patient workflow is exercised by the new in-memory jobs. Existing full regression tests are used for workflow, queue, metrics and production routing behavior. Browser screenshot evidence, when available, comes from the UI contract test and is not live inference evidence. Historical checkpoint and training sources are preserved.

Known limits: single backend instance, local filesystem result storage, no distributed queue/resume, maximum 200 patients and one run, no multi-seed scientific confirmation feature, bounded sampled decisions, three allowlisted historical learned checkpoints, and runtime-dependent availability. No new learning or confirmation research phase is started.

## Files

Backend adds `src/modules/simulation/ai-routing-lab/` (contracts, paths, worker client, capability registry, runner/job, service/controller, history and tests), registers it in SimulationModule, and adds `scripts/verify-ai-routing-lab.ts`. Frontend adds the Admin page, typed feature API and Playwright test, plus one sidebar item. Python adds `lab_inference.py` and its contract tests. This document and the ignored local environment rule complete the source changes.

## Final verification — 22 October 2026

All eight registered policies were operational in the installed local environment. The three learned checkpoints completed genuine simulator inference, not substituted routing. Each policy completed two identical paired demonstrations with exact action/metric replay: 16 paired executions across eight new seeds, or 32 individual trajectories. These repeats establish implementation determinism, not independent statistical confirmation. A separate Candidate-Aware PPO asynchronous job also completed through AiRoutingLabService and the child-process job path, with the executed checkpoint hash matching readiness metadata. Cancellation and duplicate/concurrent submission rejection passed. Checkpoint hashes were identical before and after.

| Verification | Result |
|---|---|
| Full backend regression | 61 suites, 482 tests passed, including frozen SYSTEM parity |
| Final focused lab tests | 3 suites, 36 tests passed; overlaps the earlier full suite and includes added authorization/lifecycle coverage |
| Python research and inference contracts | 48 tests passed; one existing Gymnasium unconventional-shape advisory for the custom candidate policy |
| Existing frontend unit tests | 5 passed |
| Browser tests | 11 passed: 6 lab cases and 5 existing Algorithm Benchmark cases |
| Type checks | Frontend and backend passed |
| Lint | Added frontend/backend implementation and tests passed |
| Real paired inference | All 3 learned models and all 5 non-learned policies passed deterministic replay |
| Async execution | Non-learned and Candidate-Aware PPO jobs completed; cancellation/concurrency checks passed |
| Historical artifact integrity | Three selected checkpoint SHA-256 values unchanged; no training or historical experiment entry points executed |

The initial sandbox Jest run encountered temporary-cache rename permission errors. It was rerun with a workspace cache and normal local process access. A malformed ignored `.next/dev/types/validator.ts` generated file caused an initial frontend type error; removing that specific generated file restored the type check. Cold model imports exceeded the first 30-second startup limit; the bounded limit is now 60 seconds, and readiness loads asynchronously. A lookahead run exceeded its existing 100 ms budget under host contention and correctly failed rather than substituting SYSTEM; the final complete replay passed all policies. Initial browser startup timeouts and an ambiguous test-only alert selector were resolved with an opt-in slower-workstation configuration and a precise selector. No performance gate, policy definition or metric was relaxed.

Preserved evidence:

- `docs/phase-ui-ai-1-verification.json`: actual demonstration metrics, scenario hashes, checkpoint hashes, asynchronous learned job and automated test counts.
- `artifacts/ai-routing-lab-verification/verification.json`: full local runner evidence, including bounded decision samples (ignored runtime artifact).
- `artifacts/ai-routing-lab-verification/async-verification.json`: additional real asynchronous learned job evidence (ignored runtime artifact).
- `docs/screenshots/phase-ui-ai-1-ai-routing-lab.png`: visually inspected browser UI contract-test screenshot. Its numbers are explicit test fixtures; use the JSON verification evidence for actual inference results.

![AI Routing Lab UI contract-test screenshot; displayed values are test fixtures](screenshots/phase-ui-ai-1-ai-routing-lab.png)

Re-run verification from repository root (set AI_LAB_PYTHON first):

```powershell
# Backend: existing full suite, including SYSTEM parity
cd Backend
npm run test:ci -- --cacheDirectory ../artifacts/ai-routing-lab-jest
npm run typecheck
npx ts-node --transpile-only scripts/verify-ai-routing-lab.ts

# Frontend: run in a separate shell
cd Frontend
npm run test:unit
npm run typecheck
npx playwright test --config playwright.ai-lab.config.ts e2e/ai-routing-lab.spec.ts e2e/simulation-benchmark.spec.ts

# Python: run from repository root
.\.venv-ai-lab\Scripts\python.exe -m pytest research_rl -q -o cache_dir=artifacts/ai-routing-lab-pytest
```

The opt-in Playwright configuration uses one worker, webpack and longer cold-start/test limits; it does not change the default benchmark tests or application behavior. No test dependency remains unavailable in the installed environment. Full authenticated deployment against the dedicated simulation database was not launched; UI contracts, real isolated simulation jobs, and endpoint authorization/validation were verified separately.

Exact phase-owned source additions: `Backend/scripts/verify-ai-routing-lab.ts`; all 12 files in `Backend/src/modules/simulation/ai-routing-lab/`; `Frontend/src/app/(staff)/admin/ai-routing-lab/page.tsx`; `Frontend/src/features/ai-routing-lab/api.ts`; `Frontend/e2e/ai-routing-lab.spec.ts`; `Frontend/playwright.ai-lab.config.ts`; `research_rl/lab_inference.py`; `research_rl/test_lab_inference.py`; this report, the verification JSON and screenshot. Modified integration files: `Backend/src/modules/simulation/simulation.module.ts`, `Frontend/src/components/layout/staff-sidebar.tsx`, `.gitignore`. Pre-existing research/service edits were preserved. Phase UI-AI-1 ends here.
