# Simulation and research baseline

Implementation and artifact inventory findings are **VERIFIED (source/filesystem inspection)**. Historical numbers are **VERIFIED as recorded artifact contents only**, not reproduced outcomes. Fresh verification in this phase consists of small unit fixtures, not experiments. No large simulation or training run was executed and no historical output/configuration was rewritten.

## Distinct execution systems

| System | Model and isolation boundary |
|---|---|
| Nest simulation orchestrator | `Backend/src/modules/simulation/orchestrator/simulation-orchestrator.service.ts`; creates fixtures, acquires room leases and invokes real Visits/CheckIn/Doctor services. Writes physical-room database state. Default-off guard does not make a production database disposable. NOT RUN. |
| Pure benchmark | `benchmark/benchmark-runner.ts:10` delegates to `research-routing/research-episode.controller.ts`; private in-memory states; uses shared production strategy classes through `benchmark-strategy.factory.ts`. No real DB or patient APIs. Small existing tests only executed. |
| Prearrival research | `prearrival-research/simulator.ts`; explicit WAITING/CHECKED_IN/IN_PROGRESS, separate prearrival set and physical FIFO queue. SYSTEM_WITH_PREARRIVAL versus SYSTEM_WITHOUT_PREARRIVAL; read-only shared selector. Additional development/qualification simulators and analysis scripts are distinct research branches. Inventoried, not rerun. |
| AI routing lab | `ai-routing-lab/policy-registry.ts` exposes learned checkpoints, observable heuristics and lookahead demos; requires simulation permission/environment, subprocess workers and optional Python research stack. No model probes/training/lab jobs were run. Existing artifacts are not evidence of current runtime availability. |

## Production-service simulator

VERIFIED (source): event heap sorts `(simTimeMs, seq)`; SimulationClock supports virtual time and execution modes/pace. SeededRng uses xmur3-derived named streams with mulberry32, so different concerns avoid consuming one shared random stream. It exposes exponential/normal/uniform helpers, but current orchestrator request DTO accepts **FIXED** interval and **BURST** arrivals only; the existence of an exponential RNG does not imply API Poisson support.

DoctorSimulator takes fixed or nonnegative normal service duration in seconds and converts to milliseconds when scheduling service end. Room/type mean resolution is in `simulation-service-time.ts`; no unit reinterpretation was made. PatientGenerator waits for asynchronously observed production routing, schedules WALK_COMPLETED **at the current tick**, then QR_SCANNED. No travel time is modeled there. A no-show draw calls production `cancelNoShow`. Queue and RoomRuntime use real services. Real database timestamps, JWT/QR expiry and shift eligibility still use wall time, while metrics use simulation events. **INFERRED**: lockstep determinism of pure components does not prove database-service simulation determinism under contention or accelerated wall-clock expiry.

MetricsCollector distinguishes QR_SCANNED→SERVICE_STARTED waiting, service duration, Visit duration, throughput, per-room utilization and no-shows. Its p95 implementation uses index `floor(.95*n)` capped to n−1; pure benchmark uses `ceil(.95*n)-1`. Those quantile conventions differ at some sample sizes and must not be merged without labeling.

## Pure benchmark exact baseline

VERIFIED (source): supported algorithms SYSTEM, SHORTEST_QUEUE, ROUND_ROBIN, RANDOM, LEAST_UTILISED. SYSTEM instantiates `MinEstimatedWaitingTimeStrategy` directly. Fresh strategy instances isolate round-robin/least-utilised state per run; RANDOM uses seeded routing stream.

`benchmark-scenario.generator.ts` provides five services, two rooms per service, three workflows:

- INDEPENDENT: A–E have no prerequisites.
- SEQUENTIAL: A→B→C→D→E.
- PARTIAL: A→C, B→D, C+D→E.

HOMOGENEOUS means 300 seconds per service; HETEROGENEOUS means A=300, B=600, C=420, D=900, E=240. Rooms within a service share its expected duration. Patients arrive every 10,000ms; durations are per-patient/service uniform 80–120% of expected, rounded to whole seconds then converted to ms. A SHA-256 materialization fingerprint produces scenario ID.

`research-episode.controller.ts:93–133`: assignment immediately enqueues, with no separate travel/check-in stage. Only one queued/in-service step per patient. Idle rooms sort queue by **readyAtMs then insertion sequence**, not simply arrival/check-in order. Wait samples are service start minus queuedAtMs; dependency-ready delay before selection is not counted as queue wait. Independent services can wait to be selected while READY. Events are capped at 2,000 (`emit`); aggregate metrics use internal samples, so large-run event-derived decision counts/replay cannot assume a complete trace.

| Metric | Pure benchmark definition |
|---|---|
| Mean wait | Arithmetic mean of service start − queue insertion across steps, ms; experiment exports seconds. |
| P95 wait | Sorted sample at min(n−1, ceil(.95*n)−1). |
| Max wait | Largest step wait. |
| LOS | Mean patient final completion − initial arrival. |
| Throughput | Scenario patient count / elapsed simulation hours at result; valid only when fully drained. Experiment asserts completion. |
| Utilization | Each room's accumulated busy ms / final simulation time; mean room percentage. |
| Completed patients | Count of completed LOS samples. |
| Routing decisions | Not a field in BenchmarkMetrics. Research traces/production RoutingDecision exist, but capped benchmark events cannot establish complete counts for large runs. |

## Historical artifact inventory and reproducibility

The [machine-readable inventory](verification/historical-artifact-inventory.json) records 11 directories, file counts, byte sizes and root filenames under `docs/benchmark-results`; observed total 36,490 files / 1,180,292,865 bytes. This is an inventory, not a claim that every trace was independently replayed.

| Historical directory | Contents / handling |
|---|---|
| `final-multiseed` | 23 files, raw/aggregated/paired CSV, config, summaries/discussion/thesis tables/figures. Config and summary were already modified before audit. |
| `hybrid-research` | Feasibility, budget/stop gates and evidence matrix. |
| `prearrival-research-v1` | Explicit-delay experiments, integrity manifests, tests, traces and independent replay/report pipeline. |
| `prearrival-research-pa2` through `pa6` | Follow-up paired analyses, mechanism/fairness/arrival/profile studies and their recorded artifacts; preserve separate provenance. |
| `prearrival-routing-phase0` | Prior research-routing baseline materials, distinct from this architecture Phase 0 directory. |
| `prearrival-routing-development` | Development protocol/results/analysis/integrity material. |
| `prearrival-routing-qualification` | Qualification protocol and frozen evaluation material. |

Additional research artifacts live under `research_rl/artifacts` and phase-ai/phase-ui-ai documentation. Registry references `smoke-v1/model-final.zip`, `candidate-v2/model-final.zip`, `counterfactual-learning-v1/candidate-value-model.pt` and training logs; their availability/compatibility was not probed. Other candidate families include residual workload ETA, projected workload, conditional RR/SYSTEM, short-horizon queue-area and hospital-wide lookahead. These are not production policy choices.

Historical `final-multiseed/summary.md` records generation 2026-10-09 and 30 paired seeds × 2 profiles × 3 workflows × 5 algorithms, 100 patients/run. For example, its Homogeneous/Independent SYSTEM row reports mean wait **1378.37 ± 12.12s**, P95 **9016.87 ± 209.90s**, LOS **8394.72 ± 67.07s**, throughput **22.92 ± 0.24/hour**, utilization **95.68 ± 1.04%** (mean ± sample SD). These numbers were read, **not recomputed** in Phase 0 and are not a new benchmark result or production measurement.

`benchmark-experiment.ts:16` defaults seeds 20261001–20261030 and paired materializations; sample SD, median/min/max and Student-t 95% CIs are implemented, with configured t-critical values for df 1–30. Paired comparisons align by seed and report absolute/relative differences. Small tests verify statistics and pairing. The runner has been modified in this dirty tree; exact equivalence to every archived run remains **UNKNOWN** despite passing small compatibility tests.

Reproduction requires freezing the **working-tree** source/lockfiles, scenario/config/seed, simulator version, queue/time definitions and hardware/runtime for wall-budget planners. Use a new output directory. Existing experiment scripts can write historical paths, and prearrival tests reference protected manifests; they were not blindly invoked. [Protected source hashes](verification/protected-source-hashes.json) cover source/migrations and selected small historical root configs/summaries; large traces were inventoried only. Hash capture occurred during the audit before report finalization, not before the user's prior edits.

## Travel-aware comparison preparation — UNVERIFIED protocol proposal

Separate three arms: (1) unchanged SYSTEM, (2) unchanged SYSTEM plus navigation guidance, (3) explicitly versioned travel-aware candidate. Guidance-only can change realized walking/adherence while leaving assignments unchanged; keep both policy and mobility assumptions explicit.

Materialize arrivals, service durations, origins, mobility/walking speeds, accessibility and multi-floor/lift assumptions with independent seeded streams and paired maps. Distinguish estimated travel used by the policy from realized travel; never expose future realized service/check-in times to the candidate. Use separate development and held-out seeds/scenarios, predefined practical effect/fairness gates, paired uncertainty intervals, and label exploratory multiple comparisons.

Record timestamps: ready, assignment, departure, physical arrival, successful check-in, service start/end, final Visit end. Derive travel, post-arrival wait, assignment-to-service, ready-to-service and full journey separately. Include throughput, utilization, max/tail waits, service/room/patient subgroup fairness, walking-speed strata, missed check-ins/no-show/cancellation, completed versus censored visits, routing count and compute/adapter latency. Test disconnected/unknown estimates and unreachable routes without treating missing estimates as zero.

**INFERRED from lifecycle**: queue processing overlaps travel. A pre-arrival assignment contributes EWT immediately but cannot be served until check-in; other arrived patients may be served first. Check-in order can differ from assignment order. Thus simply adding travel to today's EWT can double-count overlapping time or misrepresent arrival order; it is a candidate hypothesis, not a validated objective. Research must model prearrival and physical queues separately and reproduce production semantics before claiming improvement. Existing prearrival simulator offers a useful isolated foundation; the immediate-enqueue benchmark does not test this mechanism.
