import * as assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const read = (path: string) => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const execution = read('artifacts/ui-ai-3/execution.json'), browser = read('artifacts/ui-ai-3/browser-evidence.json'), tests = read('artifacts/ui-ai-3/backend-tests.json');
assert.equal(tests.success, true); assert.equal(tests.numPassedTests, 479);
assert.equal(browser.authenticated, true); assert.equal(browser.mockedResponses, false); assert.equal(browser.runs.length, 9);
assert.ok(browser.runs.every((r: any) => r.status === 'COMPLETED'));
assert.equal(execution.parity.length, 6); assert.equal(execution.protectedSourcesUnchanged, true);
const hash = (path: string) => createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex');
for (const [path, expected] of Object.entries(execution.protectedHashes)) assert.equal(hash(path), expected);
const screenshotDirectory = 'docs/screenshots/phase-ui-ai-3'; mkdirSync(resolve(root, screenshotDirectory), { recursive: true });
const screenshots = browser.screenshots.map((name: string) => { assert.ok(existsSync(resolve(root, 'artifacts/ui-ai-3', name))); copyFileSync(resolve(root, 'artifacts/ui-ai-3', name), resolve(root, screenshotDirectory, name)); return { path: `${screenshotDirectory}/${name}`, sha256: hash(`${screenshotDirectory}/${name}`), source: 'Real authenticated application; no mocked responses' }; });
const summary = (r: any) => ({ id: r.id, config: r.config, scenarioHash: r.result.scenarioHash, checkpoint: r.result.checkpoint, parameterIntegrity: r.result.parameterIntegrity, totalPairedRuntimeMs: r.result.totalPairedRuntimeMs, results: r.result.results });
const directSummary = (r: any) => ({ config: r.config, scenarioHash: r.scenarioHash, checkpoint: r.checkpoint, parameterIntegrity: r.parameterIntegrity, totalPairedRuntimeMs: r.totalPairedRuntimeMs, results: r.results });
const find = (id: string) => browser.runs.find((r: any) => r.config.policyId === id).result.results[1].diagnostics;
const cv = find('CANDIDATE_VALUE'), rr = find('CONDITIONAL_RR_SYSTEM'), la = find('LOOKAHEAD_2'), lb = find('LOOKAHEAD_3');
const medium = browser.runs.at(-1).result.results[1].diagnostics;
const two = execution.runs.find((r: any) => r.config.policyId === 'LOOKAHEAD_2'), three = execution.runs.find((r: any) => r.config.policyId === 'LOOKAHEAD_3');
const trace = (r: any) => r.decisions.filter((d: any) => d.trajectory !== 'SYSTEM').map((d: any) => ({ patientId: d.patientId, simTimeMs: d.simTimeMs, action: d.selectedAction, systemOnCurrentState: d.systemOnCurrentState, observableStateHash: d.observableStateHash, planning: d.diagnostics }));
const verification = {
  phase: 'UI-AI-3', verdict: 'INTERPRETATION READY', verifiedAt: new Date().toISOString(),
  purpose: 'Fresh-seed descriptive demonstrations and regression verification; no new scientific confirmation experiment',
  authenticatedBrowser: { authenticated: true, mockedResponses: false, cookieInjection: false, journeysPassed: 1, policyRuns: 8, additional100PatientRun: true, runs: browser.runs.map(summary) },
  diagnosticsAudit: { sameStateSystemReevaluation: 'All retained real observations recomputed with unchanged SYSTEM and exact step/room identity; state hashes matched', fullRunCounters: { decisions: medium.totalDecisions, retainedResearchRows: 100, scope: '100-patient completed research trajectory' },
    directRuns: execution.runs.map(directSummary), conditionalActivation: { results: execution.conditionalActivation.results, config: { workflow: 'SEQUENTIAL', processingProfile: 'HOMOGENEOUS', seed: 90003002, patientCount: 4 } },
    lookahead: { ...execution.lookahead, comparedDecisionCount: trace(two).length, exactRetainedSequencesCompared: true, depth2Trace: trace(two), depth3Trace: trace(three) } },
  metricAudit: { status: 'PASS', parity: execution.parity, wait: 'SERVICE_STARTED - QUEUED (physical room entry), all service starts; completed successful runs have every service observed', p95: 'Nearest rank: sorted[ceil(0.95*n)-1]; zero only for empty population', los: 'PATIENT_COMPLETED - ARRIVED', throughput: 'scenario patient count / (simulationTimeMs / 3600000); completed count verified equal', utilization: 'Arithmetic mean across single-capacity rooms: 100*busyTimeMs/simulationTimeMs; all idle time included', throughputUtilizationRelationship: 'For paired complete runs with fixed work W, room count K and patients N: utilization=100W/(K*T), throughput=N*3600000/T; equal relative changes follow mathematically', percentage: '(research-SYSTEM)/SYSTEM*100; zero denominator N/A; utilization neutral' },
  regression: { backend: { suitesPassed: tests.numPassedTestSuites, testsPassed: tests.numPassedTests, failed: tests.numFailedTests }, python: { passed: 49, advisoryWarnings: 1 }, frontendUnit: { passed: 9 }, uiContract: { passed: 15 }, authenticatedBrowser: { passed: 1, runs: 9 }, backendTypecheck: 'PASS', frontendTypecheck: 'PASS', backendChangedFileLint: 'PASS', frontendChangedFileLint: 'PASS', systemParity: 'Six fresh workflow/profile cells PASS' },
  screenshots, protectedHashes: execution.protectedHashes, protectedSourcesUnchanged: true, trainingExecuted: false, protectedSeedsExecuted: false,
  exclusions: ['Three historical backend test files that execute frozen seeds were excluded; equivalent fresh-seed SYSTEM and metric checks were executed', 'Original observed 100-patient run has no supplied run ID/configuration; these findings concern independently recorded fresh demonstrations'],
  limitations: ['One scenario per demonstration; no statistical superiority claim', 'Historical runs without diagnostic events remain unavailable', 'Only first 100 decision states per trajectory are retained; full-run counters and hashes cover all decisions', 'Failed/cancelled runs expose status/errors, not a completed diagnostic summary; completed-run zero failures is not a lifetime failure total', 'PPO logits/probabilities are not recorded or invented', 'Existing 100ms planner wall-time cap remains host-load-sensitive; no budget was changed', 'Simulator rooms are single-capacity; utilization audit does not assert correctness for a hypothetical multi-capacity extension', 'Independent event reconstruction uses four-patient cases below the existing 2000-event export cap'],
};
writeFileSync(resolve(root, 'docs/phase-ui-ai-3-verification.json'), JSON.stringify(verification, null, 2));
const f = (value: number) => value.toFixed(3);
const report = `# Phase UI-AI-3 — Results Interpretation & Decision Diagnostics

**Final verdict: INTERPRETATION READY**

Verified locally on ${verification.verifiedAt}. This phase adds presentation and instrumentation to the existing research-only AI Routing Lab. It does not train models, change production routing, change policy selection rules or revise historical verdicts.

## 1. Initial audit and implementation plan

Inspected the UI-AI-1/2 reports and verification JSON, lab page/API/results/explorer, registry, Python inference bridge, simulator metrics and response DTO, heuristic and planner implementations, runtime boundaries, and the AI-4C, AI-5B and AI-6A source reports. Existing reusable pieces included shared Cards/Selects/Buttons, React Query polling, strict input validation, the exact same-state SYSTEM recommendation, authoritative paired controller metrics and bounded 20-row decision pagination.

Before edits, the plan was to add full-trajectory diagnostic counters while preserving sampled row limits; expose existing policy reasons/scores and planner diagnostics; reuse one metric selector for four KPI cards, charts and table; verify state identity and formulas using fresh seeds; then exercise the authenticated UI and record real screenshots. No large chart dependency or unrelated refactor was introduced. Existing unrelated dirty files were preserved.

The gaps were three KPI cards without per-card deltas, only a mean-wait chart, no dynamic tradeoff description, incomplete policy-specific diagnostics and no full-run summary. Existing actual SYSTEM trajectory rows were correctly separate from counterfactual SYSTEM on research states; that distinction was retained.

## 2. UI, KPIs and charts

Four cards show SYSTEM/research values, absolute difference, percentage, units and text/color direction for mean physical waiting, P95 waiting, LOS and throughput. The two waiting charts sit above the detailed table. Each uses its own paired zero-origin linear scale; the values and percentage labels keep small differences readable without truncating axes or sharing a scale across unrelated policies. KPI, table and chart selectors are shared in result-metrics.ts. Counts are integers, durations use seconds or explicitly marked milliseconds, unavailable values are N/A, and utilization changes remain neutral.

Performance Tradeoffs is generated from observed values, including mean-versus-tail tradeoffs and equality at displayed performance precision. Runtime is excluded from performance-equality checks because host computation is not a hospital outcome. No causal explanation or statistical claim is synthesized. Every result includes: “Single paired scenario — descriptive demonstration only. No statistical superiority claim.” Existing layout/design components and keyboard-native controls are retained. Authenticated desktop/mobile checks found no document-level horizontal overflow; the wide detailed table scrolls within its container.

## 3. Decision Summary and same-state diagnostics

New completed runs record every successful research decision into a full-trajectory accumulator before applying the explorer sample limit. The summary reports actual decision/validity events, same-state comparisons, agreement/disagreement, explicitly recorded SYSTEM retention/fallback, inference failures and available mean/nearest-rank P95 inference/planning latency. Policy-inapplicable or absent fields are null/N/A, not zero. Failure events for incomplete runs remain in run status; the summary is explicitly scoped to the completed trajectory.

For each retained row, the runner saves the observable hospital state and SHA-256, READY steps, eligible step/room candidates, chosen step/room, action-mask validation, simulation timestamp, actual existing queue-work ETA and the independently evaluated SYSTEM recommendation on that same observation. The final verifier recomputed SYSTEM from every saved observation and matched the recommendation and state hash. Both candidate identity components must match. Separate baseline trajectory decisions are never joined by patient/index/time to estimate agreement.

All/agreement/disagreement/fallback/invalid/missing filters execute before pagination. Agreement excludes baseline self-agreement and unavailable comparisons. Missing diagnostics are selectable; unknown agreement is never classified as disagreement. Rows remain first 100 per trajectory, pages remain at most 20. The extra authenticated 100-patient Candidate Value demonstration recorded **${medium.totalDecisions} research decisions** while retaining **100 research rows**. Full sequence digests include patient, timestamp, step and room for every action; they do not establish state identity by themselves.

## 4. Candidate Value findings

The original saved threshold and strict selection rule are unchanged: score alternatives only; choose the minimum alternative only if score-seconds × 1000 < −saved threshold, otherwise retain SYSTEM. No-alternative decisions retain SYSTEM without evaluating the neural scorer. The recorded scores target counterfactual **episode mean physical waiting delta versus SYSTEM**, following the original training label deltaMeanWaitingTimeMs/1000. They are not the selected patient's predicted queue wait and not PPO probabilities.

In the authenticated 20-patient seed **90003011** run: **${cv.modelEvaluations}** model evaluations, **${cv.alternativeProposals}** best-alternative proposals, **${cv.acceptedAlternatives}** accepted alternatives, **${cv.conservativeRejections}** conservative rejections, **${cv.explicitFallbacks}** explicit SYSTEM retentions and **${cv.agreements}/${cv.totalDecisions}** same-state agreements. Recorded reason: CONSERVATIVE_THRESHOLD. The checkpoint was actually invoked and scores were produced; equality is supported by traces rather than inferred from final metrics. In the additional 100-patient seed **90003012** run, evaluations/proposals/accepted/rejections were **${medium.modelEvaluations}/${medium.alternativeProposals}/${medium.acceptedAlternatives}/${medium.conservativeRejections}**. Intentional conservative retention is separate from inference failure. Python tests compared every actual score and selected action against the original saved-model implementation without calling training.

The original user-provided 100-patient reference has no supplied run ID, seed or complete configuration. These are future instrumented demonstrations, not retroactively invented historical decision details. AI-4C's existing historical conservative-collapse verdict remains unchanged.

## 5. Conditional RR/SYSTEM findings

The actual switching rule is categorical: workflow SEQUENTIAL **and** processing profile HOMOGENEOUS selects the Round Robin branch; otherwise SYSTEM. There is no numeric activation threshold. In the authenticated INDEPENDENT/HETEROGENEOUS demonstration: **${rr.conditionEvaluations}** evaluations, **${rr.roundRobinBranches}** Round Robin branches, **${rr.systemBranches}** SYSTEM branches, **${rr.disagreements}** differences from same-state SYSTEM. This explains equality for that recorded configuration. It is a specified branch, not an inference-failure fallback.

A separate four-patient fresh demonstration, seed **90003002**, used the already-supported SEQUENTIAL/HOMOGENEOUS configuration and recorded **20 Round Robin branch activations**. No threshold changed and no activation was forced. Counters derive from the implementation's actual returned reason rather than guessing from action equality; a Round Robin action can independently agree with SYSTEM.

## 6. Lookahead findings

The direct 20-patient seed **90003001** runs used identical materialized scenarios. Their complete 100-decision retained sequences were compared entry by entry, including patient, timestamp and full action; the hashes agreed too. Their aggregate metrics were equal. Thus these observed runs selected identical closed-loop sequences, rather than merely ending with equal metrics.

For the authenticated seed **90003011** runs, both planners recorded **${la.disagreements}** same-state SYSTEM disagreements, **${la.planningNodes}/${lb.planningNodes}** expanded nodes, **${la.planningRollouts}/${lb.planningRollouts}** rollouts, maximum effective depths **${la.maxDepthReached}/${lb.maxDepthReached}**, and **${la.budgetExhaustions}/${lb.budgetExhaustions}** budget exhaustions. Their full-sequence hashes also match. Depth counts were **${JSON.stringify(la.depthCounts)}** for each. Maximum observed currently routable population was **${la.maxRootRoutablePatients}**.

The unchanged planner only assigns currently routable observed patients during search; it does not advance completion/arrival events to expose new patients. Assigning a search action removes that patient from the immediately routable set. With at most two such patients, the recorded depth-3 planner never reached a third level. This trace-supported search-horizon limitation is consistent with the existing AI-6A explanation. It does not establish equivalence in every possible scenario. Objectives, operation budgets (64/160), candidate limit 3, rollouts 4, runtime limit 100 ms, weights and planning stream were untouched.

Mean/P95 planning latency in the authenticated demonstrations was **${f(la.meanPlanningMs)}/${f(la.p95PlanningMs)} ms** for depth 2 and **${f(lb.meanPlanningMs)}/${f(lb.p95PlanningMs)} ms** for depth 3. Host timings do not establish intrinsic depth-speed ordering. There were no successful-run planner fallbacks; any existing planner fallback still fails the lab run explicitly rather than being relabeled as successful research execution.

## 7. Metric integrity and throughput/utilization

Six fresh four-patient workflow/profile cells, seeds **90003060–90003065**, reconstructed actual events and matched unchanged benchmark SYSTEM metrics exactly. Each had 20 service-wait observations and four completed LOS observations. Event export in these small audits stays below the existing 2,000-event cap; main lab metrics and wait counts come from full controller state, not a capped event export.

| Metric | Verified implementation and population |
|---|---|
| Physical wait | SERVICE_STARTED minus QUEUED; QUEUED is room-queue entry, equivalent to ROOM_QUEUE_ENTERED. Workflow STEP_READY is not used. Recorded at every service start, including zeros; successful completed runs include all five services per patient. |
| P95 | Nearest rank on all recorded service waits: sorted[ceil(0.95 × n) − 1]. No interpolation, no zero-wait exclusion. Empty population returns zero in the authoritative controller. |
| LOS | PATIENT_COMPLETED minus ARRIVED, averaged over completed visits; does not average per-service completion times. |
| Throughput | Configured scenario population divided by final simulationTimeMs/3,600,000. Lab rejects incomplete populations, so this equals completed patients/hour. Clock starts at zero and ends after final clearance; first scenario arrival is at zero. |
| Utilization | Arithmetic mean of each room's completed busy service time/final simulationTimeMs × 100. Current simulator capacity is one per room, including uneven room allocations; all idle time within the common horizon remains in the denominator. |
| Counts | Wait observations now read directly from controller waits.length; completed patients are authoritative metrics. No decimal patient/invalid-action counts. |
| Percentages | (research − SYSTEM)/SYSTEM × 100; zero or unavailable denominator gives N/A. Negative wait/LOS is improvement, positive throughput improvement, utilization higher/lower neutral. |

For complete paired trajectories let total realized service work be W, room count K, patient count N and clearance horizon T. Work and rooms are fixed by the cloned scenario. Mean utilization U = 100W/(KT), while throughput Q = N × 3,600,000/T. Therefore U_research/U_SYSTEM = Q_research/Q_SYSTEM. The verifier checked identical summed busy work and this ratio for all eight policies. Equal relative changes are expected under these specific assumptions; no defect was found. This does not imply higher utilization is intrinsically better, or generalize to a multi-capacity/partial-clearance simulator.

## 8. Runtime measurement boundaries

| Measurement | Boundary |
|---|---|
| Paired wall time | Starts before scenario generation and ends after both trajectories and frozen-parameter verification; includes Python startup, checkpoint load, readiness probes and inference IPC. Excludes queue/HTTP/browser time and final worker shutdown. |
| Model initialization | Worker spawn through Python ready response; includes imports, checkpoint load/freeze and deterministic mask probes. |
| Per-trajectory execution | Starts after model initialization and before decision loop; includes simulator work, observation/diagnostic collection and inference IPC waits through metric collection. Excludes model startup and final parameter verification. |
| Per-decision neural latency | Python timer around request preprocessing, frozen prediction and diagnostic creation; excludes JSON transport/response serialization, Node scheduling and initialization. Mean and nearest-rank P95 use actual successful neural requests. |
| Per-decision planning | Existing planner's internal timer around decide, including observable planning-state construction/search; excludes outer simulator work. |
| Simulation duration | Hospital's synthetic time from zero to final clearance; entirely different from computational wall time. |

The summed inference time uses the same request measurements. Per-trajectory runtime is never described as one routing decision's latency. Computational overhead labels do not imply clinical routing quality. Recorded measurements are host-dependent and descriptive.

## 9. Verification and regressions

- **${tests.numPassedTestSuites} backend suites / ${tests.numPassedTests} tests passed**, including research heuristics, planning, observation, queue-area, API authorization, lifecycle and new diagnostics/filter tests. Three existing files executing frozen seeds were excluded: research-routing.spec.ts, research-episode.spec.ts and benchmark-experiment.spec.ts. Their authoritative parity/metric concerns were independently checked on fresh demo seeds.
- **49 Python tests passed** with one existing Gymnasium advisory about the unconventional candidate matrix shape. Saved Candidate Value score/action/parameter parity passed; no training function ran.
- **9 frontend unit tests**, **15 fixture UI contract tests**, **one real authenticated browser journey covering nine completed runs** passed. Fixtures are only contract tests and are never screenshot/execution evidence.
- Backend/frontend TypeScript and changed-file ESLint passed. Six fresh SYSTEM parity and independent wait/P95/LOS/throughput/utilization reconstructions passed. Actual saved-state SYSTEM re-evaluation passed.
- Initial concurrent checks encountered two host-load-sensitive backend timeouts (existing 100 ms planner cap and 10 s fast-child test deadline); the complete serial rerun passed without changing limits. Initial browser login found backend unavailable; after local server startup, the actual authenticated journey passed. These initial failures were not hidden by fabricated results or relaxed policy budgets.

## 10. Screenshots and reproducibility

Real normal Admin login, existing HttpOnly-cookie proxy, Nest API, simulator and frozen checkpoints were used; no cookie injection or mocked responses. Screenshots:

${screenshots.map((s: any) => '- ' + s.path).join('\n')}

Desktop dashboard and mobile renderings were visually inspected. Raw local execution evidence lives under artifacts/ui-ai-3; the committed verification JSON includes complete policy summaries, exact 100-action lookahead comparison traces, scenario/checkpoint hashes and screenshot hashes. Persisted actual browser run IDs are included for reopening through ?run=.

To reproduce from the repository root, use the existing development database/Admin configuration and installed .venv-ai-lab. Do not reset or reseed data:

~~~powershell
$env:AI_LAB_PYTHON = (Resolve-Path '.venv-ai-lab/Scripts/python.exe').Path
$env:SIMULATION_ENABLED = 'true'
cd Backend
npm run start:dev
~~~

In another terminal:

~~~powershell
cd Frontend
npm run dev
~~~

Sign in at http://localhost:3001/login, open AI Routing Lab, select a policy, SYSTEM baseline, 20 patients, INDEPENDENT/HETEROGENEOUS, balanced rooms and seed 90003011. Run each policy with the same configuration. For full-counter validation use Candidate Value, 100 patients and seed 90003012. For the conditional branch use SEQUENTIAL/HOMOGENEOUS, four patients and seed 90003002. Compare lookahead traces only when scenario hashes match. These are reproducible demos, not independent confirmation trials.

Verification commands (from the indicated directory):

~~~powershell
# Backend
node -r ts-node/register/transpile-only scripts/verify-ai-lab-diagnostics.ts
node node_modules/jest/bin/jest.js --runInBand --cacheDirectory ../artifacts/ui-ai-3/jest --testPathIgnorePatterns 'research-routing/research-routing.spec.ts' 'research-routing/research-episode.spec.ts' 'benchmark/benchmark-experiment.spec.ts' --json --outputFile ../artifacts/ui-ai-3/backend-tests.json
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js src/modules/simulation/ai-routing-lab scripts/verify-ai-lab-diagnostics.ts scripts/build-ai-lab-diagnostics-report.ts
# research_rl
..\\.venv-ai-lab\\Scripts\\python.exe -m pytest -q
# Frontend
node --experimental-strip-types --test tests/simulation-seconds.test.ts tests/staff-workspace.test.ts tests/ai-lab-presentation.test.ts
node node_modules/@playwright/test/cli.js test e2e/ai-routing-lab.spec.ts e2e/simulation-benchmark.spec.ts --config playwright.ai-lab.config.ts
node node_modules/@playwright/test/cli.js test e2e-live/ai-routing-diagnostics.spec.ts --config playwright.ai-lab-live.config.ts
node node_modules/typescript/bin/tsc --noEmit
node node_modules/eslint/bin/eslint.js src/features/ai-routing-lab tests/ai-lab-presentation.test.ts e2e/ai-routing-lab.spec.ts e2e-live/ai-routing-diagnostics.spec.ts
# Backend, after execution evidence exists
node -r ts-node/register/transpile-only scripts/build-ai-lab-diagnostics-report.ts
~~~

## 11. Files changed in this phase

- Backend/src/modules/simulation/ai-routing-lab: lab-runner.ts, inference-worker.ts, decision-page.ts, new decision-diagnostics.ts and decision-diagnostics.spec.ts.
- research_rl: lab_inference.py and test_lab_inference.py (inference diagnostics/reference tests only).
- Frontend/src/features/ai-routing-lab: results.tsx, presentation.ts, api.ts, decision-explorer.tsx, new result-metrics.ts and decision-summary.tsx.
- Frontend/tests/ai-lab-presentation.test.ts, Frontend/e2e/ai-routing-lab.spec.ts and new Frontend/e2e-live/ai-routing-diagnostics.spec.ts.
- New Backend/scripts/verify-ai-lab-diagnostics.ts and build-ai-lab-diagnostics-report.ts.
- This report, docs/phase-ui-ai-3-verification.json and real screenshots under docs/screenshots/phase-ui-ai-3.

## 12. Integrity and limitations

Protected production routing, minimum-wait strategy, Prisma schema, simulator/event/queue semantics, scenario generator, observation v2, reward, all training sources/checkpoints and heuristic/planner source hashes match the preserved snapshots. Frozen model parameter digests match before/after inference. No training, frozen benchmark execution, reserved AI-4C.2 holdout or untouched AI-6A confirmation scenario was used. Historical reports/results were read only. No new research experiment, routing objective, planner budget or threshold change was introduced.

Historical runs cannot acquire unrecorded branch/score details retroactively. The user reference scenario's exact cause cannot be asserted without its run/configuration; new traces demonstrate documented mechanisms in fresh scenarios. A completed-run zero failure count is not a lifetime failure statistic. Failed/cancelled attempts retain their existing explicit status/errors and do not produce a completed summary. Only sampled states are retained, while full counts/hash cover the complete run; PPO logits/probabilities are not recorded. Runtime caps remain sensitive to extreme host load. The metric audit covers this simulator's current single-capacity complete-clearance semantics, not hypothetical extensions. All interpretations are descriptive and do not change historical research verdicts.

**INTERPRETATION READY. Phase UI-AI-3 ends here.**
`;
writeFileSync(resolve(root, 'docs/phase-ui-ai-3-results-diagnostics.md'), report);
console.log('Verified report, JSON and real screenshots written');
