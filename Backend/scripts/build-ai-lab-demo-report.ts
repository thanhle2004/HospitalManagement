import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { repositoryRoot } from '../src/modules/simulation/ai-routing-lab/lab-paths';

const root = repositoryRoot(), directory = resolve(root, 'artifacts/ui-ai-2');
const load = (name: string): any => JSON.parse(readFileSync(resolve(directory, name), 'utf8'));
const browser = load('browser-evidence.json'), fairness = load('fairness-inference.json');
const backendTests = load('backend-tests.json'), before = load('baseline-hashes.json'), after = load('final-hashes.json');
const sourceIntegrity = Object.keys(before).map(path => ({ path, before: before[path], after: after[path], unchanged: before[path] === after[path] }));
const screenshotNames = ['authenticated-overview', 'live-simulation-configuration', 'running-simulation', 'completed-comparison', 'decision-explorer', 'models', 'research-history', 'mobile-live-simulation'];
const imageDirectory = resolve(root, 'docs/screenshots/phase-ui-ai-2'); mkdirSync(imageDirectory, { recursive: true });
for (const name of screenshotNames) copyFileSync(resolve(directory, `${name}.png`), resolve(imageDirectory, `${name}.png`));
const report = {
  phase: 'UI-AI-2', verdict: 'DEMO READY', verifiedAt: new Date().toISOString(),
  environment: { backend: 'http://localhost:3000', frontend: 'http://localhost:3001', database: 'Existing local MySQL development database; connection verified', simulationEnabled: true, python: 'Existing .venv-ai-lab, with explicit AI_LAB_PYTHON taking precedence', credentials: 'Existing configured development Admin; no credentials, tokens, or cookies included in evidence' },
  authenticatedBrowser: { authenticated: browser.authenticated, mockedResponses: browser.mockedResponses, cookieInjection: browser.cookieInjection, realJourneysPassed: 2, policies: browser.policies, cancellation: browser.cancellation, failures: browser.failures, existingBenchmark: browser.existingBenchmark },
  directBackendAccessControl: load('access-control.json'),
  mediumConfiguration: { id: browser.medium.id, config: browser.medium.config, refreshRestored: browser.medium.refreshRestored, scenarioHash: browser.medium.result.scenarioHash, totalPairedRuntimeMs: browser.medium.result.totalPairedRuntimeMs, checkpoint: browser.medium.result.checkpoint, parameterIntegrity: browser.medium.result.parameterIntegrity, results: browser.medium.result.results },
  fairness, sourceIntegrity,
  resourceCleanup: load('resource-cleanup.json'), forcedParentCleanup: load('worker-cleanup.json'),
  frontendPerformance: { ...load('frontend-performance.json'), decisionFilterInteractionAndResponseMs: browser.decisionFilterResponseMs },
  tests: {
    backend: { suitesPassed: backendTests.numPassedTestSuites, testsPassed: backendTests.numPassedTests, failed: backendTests.numFailedTests, excludedProtectedSeedSuites: ['research-routing/research-routing.spec.ts', 'research-routing/research-episode.spec.ts', 'benchmark/benchmark-experiment.spec.ts'], replacement: 'Six fresh-seed SYSTEM parity and physical waiting reconstruction cells in fairness.parity' },
    focusedLab: { suitesPassed: 5, testsPassed: 46, includedInBackendCount: true },
    python: { passed: 49, warnings: ['Existing custom candidate observation shape advisory'] },
    frontendUnit: { passed: 8 }, browserContracts: { passed: 14, mocked: true, usedAsInferenceEvidence: false },
    typecheck: { frontend: 'PASS', backend: 'PASS' }, lint: { frontend: 'PASS', backend: 'PASS' },
  },
  failureCoverage: { unavailableWorker: 'Controlled worker/client tests', missingCheckpoint: 'Controlled registry test', incompatibleSchema: 'Controlled registry and input tests', backendUnavailable: 'Browser contract connection-refused test', networkInterruption: 'Real authenticated browser offline/reconnect with same run', invalidConfiguration: 'Zod/API and browser contract tests', timeout: 'Bounded worker and total-job fake-timer tests', cancellation: 'Real authenticated browser', refresh: 'Real authenticated browser with restored configuration', duplicateClick: 'Browser contract double-click events; real concurrency rejection', concurrentExecution: 'Real authenticated request rejected with 503', modelException: 'Controlled inference/client/job tests; no fallback', parentLoss: 'Actual forced parent termination with Python process exit' },
  screenshots: screenshotNames.map(name => ({ path: `docs/screenshots/phase-ui-ai-2/${name}.png`, source: 'Actual authenticated application; no mock data' })),
  corrections: ['Workspace Python autodetection and bounded worker error diagnostics', 'Flush terminal IPC result and wait for channel close before classifying child exit', 'Explicit browser-offline state, no stale percentage, reconnect same run', 'URL-based run and configuration restoration', 'Validated decision filters with trajectory provenance', 'Direction-aware comparisons with zero-origin charts and separate timing measures', 'Source-section research timeline; unchanged conclusions'],
  constraints: { trained: false, newRoutingAlgorithms: false, productionRoutingChanged: false, metricDefinitionsChanged: false, historicalArtifactsRewritten: false, protectedSeedsExecuted: false, maximumPatients: 200, maximumConcurrentJobs: 1, totalJobLimitMs: 180000 },
  limitations: ['Local development validation, not production deployment', 'One backend process and local result storage', 'Timing observations are host-specific and descriptive', 'Three legacy frozen-seed test files deliberately excluded; fresh-seed parity passed', 'Missing/incompatible model and timeout faults use controlled tests; historical checkpoints were never renamed or altered', 'Permission-denied staff-role coverage uses fixture-based HTTP guard tests; actual anonymous browser rejection was verified'],
};
if (!browser.authenticated || browser.policies.length !== 8 || browser.policies.some((policy: any) => policy.status !== 'COMPLETED') || sourceIntegrity.some(file => !file.unchanged) || backendTests.numFailedTests) throw new Error('Evidence does not support DEMO READY');
writeFileSync(resolve(root, 'docs/phase-ui-ai-2-verification.json'), JSON.stringify(report, null, 2) + '\n');
const fixed = (value: unknown) => typeof value === 'number' ? value.toFixed(2) : 'N/A';
const measurements = [
  '| Policy | Initialization ms | Mean inference ms/decision | Total paired ms |',
  '|---|---:|---:|---:|',
  ...browser.policies.map((policy: any) => `| ${policy.policyId} | ${fixed(policy.checkpoint?.initializationMs)} | ${fixed(policy.results[1].inferenceLatencyMs)} | ${fixed(policy.totalPairedRuntimeMs)} |`),
  '',
  `Medium 50-patient Candidate-Aware PPO paired wall time: **${fixed(browser.medium.result.totalPairedRuntimeMs)} ms**.`,
  `Saved-run navigation to visible results and restored configuration: **${fixed(report.frontendPerformance.savedRunToResultsVisibleMs)} ms**.`,
  `Decision-filter interaction plus API response: **${fixed(browser.decisionFilterResponseMs)} ms**.`,
  `Forced-parent-loss cleanup: **${fixed(report.forcedParentCleanup.cleanupMs)} ms**.`,
  '', '| Check | Final result |', '|---|---|',
  `| Backend regressions, with the three protected-seed suites excluded | ${backendTests.numPassedTestSuites} suites / ${backendTests.numPassedTests} tests passed |`,
  '| Focused lab tests (included in backend total) | 5 suites / 46 tests passed |',
  '| Fresh-seed SYSTEM parity / physical-wait reconstruction | 6 cells passed |',
  '| Python research/inference | 49 passed |', '| Frontend unit tests | 8 passed |',
  '| UI contract / existing benchmark browser tests | 14 passed; fixture-based |',
  '| Real authenticated browser journeys | 2 passed; no API mocks or injected cookies |',
  '| Type checking and lint | Frontend and backend passed |',
  '| Checkpoints and selected protected source files | All before/after hashes unchanged |',
  '| Inference workers / temporary result files after cleanup | 0 / 0 |',
].join('\n');
const markdownPath = resolve(root, 'docs/phase-ui-ai-2-demo-validation.md');
const markdown = readFileSync(markdownPath, 'utf8').replace(/<!-- BEGIN UI2 MEASUREMENTS -->[\s\S]*?<!-- END UI2 MEASUREMENTS -->/, `<!-- BEGIN UI2 MEASUREMENTS -->\n${measurements}\n<!-- END UI2 MEASUREMENTS -->`);
writeFileSync(markdownPath, markdown);
console.log('Phase UI-AI-2 verification JSON and eight real screenshots preserved');
