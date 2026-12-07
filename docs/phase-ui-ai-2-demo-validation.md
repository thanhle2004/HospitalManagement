# Phase UI-AI-2 — End-to-End Demo Validation and Visualization Polish

**Final verdict: DEMO READY**

Validated on 22 October 2026 in the existing local development application. The real Admin login, frontend session proxy, protected NestJS APIs, child-process simulator and frozen Python checkpoints were used together. No browser API responses were mocked or cookies injected in the authenticated checks. This is local thesis-demo validation, not production deployment or a new scientific confirmation experiment.

## 1. Initial audit and plan

Read the Phase UI-AI-1 report/verification JSON, lab page and typed API, registry, inference client/Python worker, job runner/service/controller, history loader, Admin authentication, benchmark page and existing UI components. Phase UI-AI-1 had established real isolated inference, paired execution and fixture-based UI coverage. Its recorded limitation was the absence of authenticated full-stack browser validation.

The audit identified gaps in refresh recovery, decision filtering, comparison direction/units, source-report readability, model startup diagnostics and lifecycle coverage. The existing simulator, metric implementation, policy definitions and authentication infrastructure were retained.

The plan, recorded before application edits, was to validate the actual environment and Admin sign-in; apply targeted reliability/presentation fixes; run small authenticated demonstrations for all policies; then verify inference/fairness, failure handling, responsive presentation and regressions. Existing unrelated uncommitted work was preserved.

## 2. Local environment

The existing development servers were already listening on backend port **3000**, frontend port **3001**, and MySQL port **3306**. `/health/ready` and `/login` both returned HTTP 200. The existing database connection passed `SELECT 1`. `SIMULATION_ENABLED=true` was already configured. No database reset, migration, seed rewrite or server-authentication bypass was performed.

The normal configured development Admin credentials were read by the opt-in test from the existing backend environment, never hardcoded, displayed or included in reports. Real login used the login form and `/api/session`, producing the existing HttpOnly-cookie session. The normal frontend proxy attached backend credentials. Its same-origin mutation checks remain enabled; a probe missing Origin was correctly rejected, and the corrected concurrency probe reached the real backend lock.

The first live readiness check exposed the default Python launcher problem. The backend now prefers explicit `AI_LAB_PYTHON`, otherwise detects the existing workspace `.venv-ai-lab` interpreter, then falls back to `python`. No package installation or training was added to application startup. Worker stderr is bounded and retained for actionable Admin diagnostics. All three registered learned checkpoints loaded successfully in the installed environment.

Progress uses the existing 750 ms polling pattern; no WebSocket is required for this page. Browser offline state is handled explicitly because React Query can pause polling without raising a fetch error. Offline status hides the percentage and prevents new submissions; reconnect resumes tracking the same run.

## 3. Actual authenticated browser validation

`Frontend/e2e-live/ai-routing-lab.spec.ts` and `playwright.ai-lab-live.config.ts` are separate from mocked UI contract tests. They require running real servers and perform:

1. Normal Admin form login and navigation to Simulation, then AI Routing Lab.
2. Readiness checks and real paired execution for every available registered policy.
3. Results and Decision Explorer verification, including candidate membership, masks and state provenance.
4. A 50-patient Candidate-Aware PPO run with browser refresh and restored tracking/configuration.
5. Real cancellation and subsequent ability to start another job.
6. Real concurrent-start rejection with HTTP 503.
7. Browser offline/reconnect recovery without duplicate submission.
8. Models and source-backed Research History inspection.
9. Real execution of the existing Algorithm Benchmark with four patients and seed 90002031.
10. Anonymous execution rejection with HTTP 401 through the normal proxy.
11. Desktop/mobile rendering, including restoration of the saved 50-patient configuration.

Both authenticated journeys passed. Anonymous execution was also rejected directly by the NestJS endpoint with HTTP 401, independently of the frontend proxy. Permission-denied staff-role behavior is additionally covered by fixture-based HTTP tests using the existing PermissionsGuard; no separate permissionless staff account was created in the developer database. The actual anonymous browser rejection was verified against the live application.

## 4. Policy-by-policy execution

Every small browser demonstration used four synthetic patients, INDEPENDENT workflow, HETEROGENEOUS processing, balanced rooms, and SYSTEM as baseline. All completed four patients and 20 service-wait observations per trajectory with zero invalid actions. The independent SYSTEM result and research result carried the same materialized scenario hash.

| Policy | Type | Fresh demonstration seed | Live status |
|---|---|---:|---|
| Initial MaskablePPO | Learned, observation v1 | 90002001 | Completed |
| Candidate-Aware PPO | Learned, candidate v2 | 90002002 | Completed |
| Candidate Value Learning | Learned conservative value policy | 90002003 | Completed |
| Residual Workload ETA | Non-learning | 90002004 | Completed |
| Projected Workload | Non-learning | 90002005 | Completed |
| Conditional RR/SYSTEM | Non-learning | 90002006 | Completed |
| Hospital-Wide Lookahead-2 | Non-learning planning | 90002007 | Completed |
| Hospital-Wide Lookahead-3 | Non-learning planning | 90002008 | Completed |

The medium, cancellation and network-recovery demonstrations used 50 patients and seeds 90002021, 90002023 and 90002024. Readiness in the installed environment was available for all eight policies; none remains operationally blocked. Diagnostic datasets, retrospective oracles and unregistered historical checkpoints remain non-executable as designed. Operational readiness does not change any historical performance verdict.

## 5. Real inference and checkpoint integrity

Initial PPO loaded its actual MaskableActorCriticPolicy and 1,249-value observation/preprocessing v1 contract. Candidate-Aware PPO loaded CandidateAwarePolicy with the existing 8 global / 12 candidate features, padded masks and stable candidate catalog. Candidate Value loaded the saved CandidateValueModelV1 architecture/state with its recorded threshold.

The inference worker now records a digest of the loaded state dictionary and confirms it again after simulation. All real learned runs reported frozen parameters and an unchanged parameter digest. Checkpoint SHA-256 values also matched the initial phase snapshot. Each inference remains deterministic, masked and inference-only; each worker loads its checkpoint once and reuses it across decisions.

An additional fresh-seed replay repeated each learned policy with identical observations/scenarios and matched routing actions, same-state SYSTEM recommendations and final metrics exactly. Candidate Value was also tested against the original saved-model implementation on an actual four-patient PARTIAL episode: feature construction, alternatives-only scoring, catalog ordering, strict `scoreSeconds * 1000 < -thresholdMs`, and SYSTEM retention all matched. Retaining SYSTEM under the saved conservative threshold is the model's specified selection rule, not an inference-failure fallback. No training function was invoked.

Initialization latency, neural inference latency and total paired execution time are distinct recorded measurements. Any inference exception, invalid output or changed checkpoint/parameter digest fails the run explicitly. No failure is relabeled as successful AI routing.

## 6. Paired fairness and authoritative metrics

The existing runner materializes the patient population, arrivals, workflow DAGs, room definitions and service-duration realizations once, then passes independent clones to the two trajectories. Policy-specific computation cannot consume or change the exogenous workload RNG. Routing can change queues and completion order without changing that workload. Observation v1/v2 and the existing sanitized planning state remain unchanged and exclude hidden future realizations.

`Backend/scripts/verify-ai-lab-demo.ts` independently matched recorded scenario hashes to the materialized scenario and checked six fresh-seed workflow/profile SYSTEM parity cells, using seeds 90002060–90002065. It reconstructed physical waiting from actual events: the existing simulator's `QUEUED` event is the room-queue entry, so waiting is **SERVICE_STARTED − QUEUED**, equivalent to the required SERVICE_STARTED − ROOM_QUEUE_ENTERED definition. It did not use workflow READY time. Mean and nearest-rank P95 matched the authoritative metrics, with all 20 observations complete per small cell.

LOS, completion throughput and room utilization continue to come from the unchanged simulator. The selected production routing, Prisma schema, controller/metrics/event semantics, observation v2, reward and training sources were unchanged in the before/after integrity snapshot.

Relative differences use `(research − SYSTEM) / SYSTEM`. Lower wait/LOS is labeled improvement; higher wait/LOS degradation. Throughput uses the opposite direction. Utilization is presented as higher/lower without implying routing superiority. A zero SYSTEM denominator produces an explicit N/A. Charts have a true zero origin and do not draw a positive minimum bar for zero waiting.

Every live result remains a descriptive single scenario. No single-run confidence interval or statistical superiority claim is generated. The 36 AI-6A confirmation scenarios and original frozen benchmark seeds were not executed by the new demonstrations or audits.

## 7. Decision Explorer correctness

The page retains the original bounded sample: first 100 decisions from each independent trajectory, paginated in groups of 20. It now supports all decisions, research/SYSTEM agreement, research/SYSTEM disagreement and invalid-action filters, plus explicit trajectory selection. Filtering happens before pagination on the backend and query inputs are validated.

Actual SYSTEM trajectory rows are distinct from counterfactual SYSTEM on the research policy's current state. The latter is calculated by the existing SYSTEM policy on the exact observation used for that research decision; it is never joined to the independently evolved baseline by patient/index/time. Agreement filters exclude SYSTEM's trivial self-agreement. Empty invalid samples are explained; a failed run's invalid-action error remains visible in status.

Rows show simulation timestamp, synthetic patient ID, READY steps, eligible room/action pairs, selected action, same-state SYSTEM recommendation, agreement/mask status and inference latency. Selected-candidate ETA is the existing observable queue-work estimate, not a neural prediction or realized future wait. Actual candidate membership and masks were checked against live responses. No real patient information is used.

## 8. Reliability and visualization changes

- Active run IDs are retained in the URL; refresh restores progress, results and configuration. Failed status checks prevent accidental new submission while execution state is unknown.
- A synchronous submit latch protects against duplicate click events, in addition to disabled controls and the real backend single-job lock.
- Ready/Starting/Running/Cancelling/Completed/Failed/Cancelled and connection-interrupted states are explicit. Percentages come only from backend progress while connected.
- A fast-job IPC defect was corrected: the child awaits terminal-message flushing before disconnecting, and the parent waits for channel close before classifying an exit as failure. Five repeated real fast-child jobs passed the regression.
- The Python worker monitors its actual parent, closing the orphan window when Windows terminates the Node parent before its PID notification is processed. Actual forced-parent-loss cleanup passed.
- Background readiness refresh retains an already-verified, unchanged checkpoint while rechecking it. Missing or changed artifacts are not carried over, each run still validates on load, and a failed recheck updates availability. This avoids a transient withdrawal of valid readiness at the cache TTL.
- Learned and non-learning choices are grouped. Training status, frozen inference readiness and historical validation remain separate.
- Results have clear absolute values/differences, percentage direction and text/color interpretation, consistent units, summary cards and a zero-origin comparison chart. Model initialization, per-decision inference, total inference and total execution are separate.
- Research History now presents a phase timeline, source-section objectives/methods/findings, readable tables and full source reports. Missing source sections are labeled unavailable rather than synthesized. Training, development, confirmation and oracle distinctions remain in their source evidence; conclusions are unchanged.

## 9. Failure and cancellation coverage

| Case | Verification mode and result |
|---|---|
| Python unavailable | Live initial readiness failure diagnosed; installed environment detection corrected; controlled lifecycle failures passed |
| Missing checkpoint | Registry test; execution unavailable; historical file never renamed or modified |
| Incompatible schema/checkpoint | Registry/input tests; unavailable or explicitly failed, no substitution |
| Backend unavailable | Browser contract connection-refused test; no false completed result |
| Frontend network interruption | Actual authenticated browser offline/reconnect; same run recovered; Start disabled and percentage hidden offline |
| Invalid configuration/protected seed | Zod/API and browser tests; rejected before execution |
| Simulation/inference timeout | Controlled total-job, startup and per-decision timeout tests; explicit failed terminal state and cleanup |
| Cancellation | Actual 50-patient learned browser job cancelled; next submission enabled |
| Browser refresh | Actual medium run restored; saved result also restored the 50-patient configuration |
| Duplicate Start events | Browser contract fired two click events; exactly one submission |
| Concurrent execution | Real second Admin request rejected with HTTP 503 |
| Model inference exception/crash | Worker/runner/job tests; failure persisted without successful results or fallback |
| Abrupt parent termination | Actual Node-parent kill; Python worker exited; no orphan |

The final resource scan found zero inference workers, zero temporary result files and zero stale RUNNING records among this phase's demonstration/test seeds. Existing persistent research result JSON is intentional local result storage. Resource limits remain one active paired job, 200 patients and 180 seconds per job; no resource limit was increased.

## 10. Measurements and regression results

<!-- BEGIN UI2 MEASUREMENTS -->
| Policy | Initialization ms | Mean inference ms/decision | Total paired ms |
|---|---:|---:|---:|
| INITIAL_PPO | 12674.18 | 5.44 | 12895.64 |
| CANDIDATE_PPO | 13556.99 | 5.42 | 13744.25 |
| CANDIDATE_VALUE | 11206.47 | 1.66 | 11298.24 |
| RESIDUAL_WORKLOAD_ETA | N/A | N/A | 38.78 |
| PROJECTED_WORKLOAD | N/A | N/A | 39.05 |
| CONDITIONAL_RR_SYSTEM | N/A | N/A | 35.25 |
| LOOKAHEAD_2 | N/A | N/A | 67.94 |
| LOOKAHEAD_3 | N/A | N/A | 74.44 |

Medium 50-patient Candidate-Aware PPO paired wall time: **9663.21 ms**.
Saved-run navigation to visible results and restored configuration: **1662.69 ms**.
Decision-filter interaction plus API response: **146.54 ms**.
Forced-parent-loss cleanup: **102.00 ms**.

| Check | Final result |
|---|---|
| Backend regressions, with the three protected-seed suites excluded | 62 suites / 475 tests passed |
| Focused lab tests (included in backend total) | 5 suites / 46 tests passed |
| Fresh-seed SYSTEM parity / physical-wait reconstruction | 6 cells passed |
| Python research/inference | 49 passed |
| Frontend unit tests | 8 passed |
| UI contract / existing benchmark browser tests | 14 passed; fixture-based |
| Real authenticated browser journeys | 2 passed; no API mocks or injected cookies |
| Type checking and lint | Frontend and backend passed |
| Checkpoints and selected protected source files | All before/after hashes unchanged |
| Inference workers / temporary result files after cleanup | 0 / 0 |
<!-- END UI2 MEASUREMENTS -->

Timing values are observations on this workstation, not hardware-independent guarantees or scientific performance estimates. Cold Python imports/model loading dominate the small learned runs. No worker pool, larger concurrency limit or algorithm change was introduced to disguise that cost.

The three legacy test files that execute frozen seeds were deliberately excluded: `research-routing/research-routing.spec.ts`, `research-routing/research-episode.spec.ts`, and `benchmark/benchmark-experiment.spec.ts`. They were not edited. Fresh-seed parity and physical-wait reconstruction provide this phase's SYSTEM checks; the rest of the selected backend regressions, including production routing and authorization, passed. Python emitted one existing custom-observation-shape advisory, with no test failure. No test dependency remains unavailable.

Initial failed attempts are retained as findings, not hidden: default Python startup, terminal IPC delivery and offline-paused polling were corrected. Development-watcher restarts interrupted checks during edits, so the final live suite ran after rebuilding. A test request lacking Origin correctly exercised the existing CSRF rejection and was corrected to test concurrency. Two verification-script type annotations and a source-report test selector were corrected. There are no outstanding failed checks in the final verification.

## 11. Files changed

Backend lab: `lab-paths.ts`, `inference-worker.ts`, `lab-runner.ts`, `lab-job.ts`, `lab.service.ts`, `lab.controller.ts`, new `decision-page.ts`, `decision-page.spec.ts`, `lab-service.spec.ts`, and expanded `inference-worker.spec.ts` under `Backend/src/modules/simulation/ai-routing-lab/`.

Backend verification scripts: `verify-ai-lab-demo.ts`, `verify-ai-lab-worker-cleanup.ts`, and `build-ai-lab-demo-report.ts` under `Backend/scripts/`.

Frontend: existing lab page and typed API; new `results.tsx`, `decision-explorer.tsx`, `research-report.tsx`, `presentation.ts`, and `run-location.ts` under `Frontend/src/features/ai-routing-lab/`; expanded UI contract tests; new `Frontend/tests/ai-lab-presentation.test.ts`, `Frontend/e2e-live/ai-routing-lab.spec.ts`, and `Frontend/playwright.ai-lab-live.config.ts`.

Python: `research_rl/lab_inference.py` and `research_rl/test_lab_inference.py` for parent cleanup, frozen-state verification and original Candidate Value semantics testing. No PPO/training implementation was changed.

Deliverables: this report, `docs/phase-ui-ai-2-verification.json`, and eight real screenshots in `docs/screenshots/phase-ui-ai-2/`. Historical research artifacts, Phase UI-AI-1 evidence, unrelated service edits, production routing, benchmark UI and Prisma schema were preserved.

## 12. Actual screenshots

These are from the authenticated application and actual simulator responses. No fixture/mock data was used as execution or screenshot evidence.

- [Overview](screenshots/phase-ui-ai-2/authenticated-overview.png)
- [Configuration with restored real run](screenshots/phase-ui-ai-2/live-simulation-configuration.png)
- [Running learned simulation](screenshots/phase-ui-ai-2/running-simulation.png)
- [Completed comparison](screenshots/phase-ui-ai-2/completed-comparison.png)
- [Decision Explorer](screenshots/phase-ui-ai-2/decision-explorer.png)
- [Models](screenshots/phase-ui-ai-2/models.png)
- [Research History](screenshots/phase-ui-ai-2/research-history.png)
- [Mobile Live Simulation](screenshots/phase-ui-ai-2/mobile-live-simulation.png)

The separate UI contract suite uses explicit test fixtures and its screenshots are not used here as real execution evidence.

## 13. Exact local startup and reproduction

The servers were already running during verification; do not start a second instance on occupied ports. If stopped, use two PowerShell terminals with the existing dedicated simulation development environment/database configuration.

Backend, from repository root:

```powershell
Set-Location 'D:\IU IT\Y5-S1\Thesis\HospitalManagement'
$env:AI_LAB_PYTHON = (Resolve-Path '.venv-ai-lab/Scripts/python.exe').Path
$env:SIMULATION_ENABLED = 'true'
Set-Location Backend
npm run start:dev
```

Frontend, in a second terminal:

```powershell
Set-Location 'D:\IU IT\Y5-S1\Thesis\HospitalManagement\Frontend'
npm run dev
```

Open **http://localhost:3001/admin/ai-routing-lab**, sign in through the normal Admin interface and wait for readiness. Credentials stay in the existing local environment. The opt-in authenticated suite reads its existing seeded Admin settings; `AI_LAB_DEMO_EMAIL` and `AI_LAB_DEMO_PASSWORD` can override those settings for another authorized development Admin without changing source code.

Authenticated browser verification, from Frontend:

```powershell
npx playwright test --config playwright.ai-lab-live.config.ts
```

Fixture-based UI regressions, separately from Frontend:

```powershell
npx playwright test --config playwright.ai-lab.config.ts e2e/ai-routing-lab.spec.ts e2e/simulation-benchmark.spec.ts
node --experimental-strip-types --test tests/simulation-seconds.test.ts tests/staff-workspace.test.ts tests/ai-lab-presentation.test.ts
npm run typecheck
```

Fresh-seed inference/fairness, cleanup and protected-seed-safe regressions, from Backend:

```powershell
npx ts-node --transpile-only scripts/verify-ai-lab-demo.ts
npx ts-node --transpile-only scripts/verify-ai-lab-worker-cleanup.ts
npx jest --runInBand --cacheDirectory ../artifacts/ui-ai-2/jest --testPathIgnorePatterns 'research-routing/research-routing.spec.ts' 'research-routing/research-episode.spec.ts' 'benchmark/benchmark-experiment.spec.ts'
npm run typecheck
```

Python, from repository root:

```powershell
.\.venv-ai-lab\Scripts\python.exe -m pytest research_rl -q -o cache_dir=artifacts/ui-ai-2/pytest
```

The browser tests do not launch or bypass a backend. Actual execution evidence remains in ignored `artifacts/ui-ai-2/`; the reviewed summary and screenshots are preserved under `docs/`.

## 14. Remaining limits and final verdict

**DEMO READY** applies to the validated local authenticated workflow. All eight registered policies completed, all three learned checkpoints performed genuine frozen inference, fairness/integrity checks passed, cancellation/recovery worked, and the existing benchmark remained functional. Training, new routing algorithms, changed research conclusions and production deployment are outside this phase and were not performed.

Limits remain one backend process, filesystem result storage, bounded decision samples, at most 200 patients, 180-second jobs and descriptive single-scenario results. Cold-start timings depend on the host. Destructive dependency/checkpoint/timeout faults were exercised through controlled tests rather than tampering with historical artifacts or interrupting the user's running backend. The selected frozen-seed legacy suites were not run. These limits do not change the historical finding that the evaluated research did not justify replacing SYSTEM.

Phase UI-AI-2 ends here.
