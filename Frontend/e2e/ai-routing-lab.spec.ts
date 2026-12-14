import { expect, Page, test } from '@playwright/test';

// UI contract fixtures only. Real simulator/inference are verified separately by backend tests.
const policy = { policyId: 'CANDIDATE_PPO', displayName: 'Candidate-Aware PPO', category: 'A — Learned model', phase: 'AI-3B.2', description: 'Frozen checkpoint', available: true, availability: 'Ready for Inference', unavailableReason: null, trainingRequirement: true, checkpointId: 'candidate-v2/model-final.zip', checkpointHash: 'fixture-hash', architecture: 'CandidateAwarePolicy', historicalVerdict: 'Did not pass historical generalization gates', runtimeDependency: 'Python', observationSchema: 'v2', actionSpace: 'Masked catalog', normalization: 'Fixed scales', supportedConfigurations: 'Synthetic patients only', knownLimitations: 'Descriptive only', training: { status: 'COMPLETED', steps: 10240, episodes: 20, epochs: null, meanReward: -123 } };
const metrics = { averageWaitingTimeMs: 1000, p95WaitingTimeMs: 3000, averageLengthOfStayMs: 20000, throughputPerSimHour: 30, averageRoomUtilizationPct: 70, completedPatientCount: 20 };
const decision = { trajectory: 'CANDIDATE_PPO', index: 0, simTimeMs: 0, patientId: 'P001', readySteps: ['SERVICE_A'], candidates: [{ visitStepId: 'SERVICE_A', roomId: 'ROOM_A_1', estimatedWaitSeconds: 0 }], selectedAction: { visitStepId: 'SERVICE_A', roomId: 'ROOM_A_1' }, systemOnCurrentState: { visitStepId: 'SERVICE_A', roomId: 'ROOM_A_1' }, agrees: true, maskValid: true, inferenceLatencyMs: 1 };
async function setup(page: Page, options: { unavailable?: boolean; failure?: boolean; running?: boolean } = {}) {
  let status = 'RUNNING', polls = 0;
  await page.context().addCookies([{ name: 'hm_staff_access', value: 'ai-lab-e2e', url: 'http://localhost:3001' }]);
  await page.route('**/api/session', route => route.fulfill({ json: { success: true, statusCode: 200, data: { id: '11111111-1111-4111-8111-111111111111', email: 'admin@test.local', role: 'ADMIN', status: 'ACTIVE', effectiveRoles: ['ADMIN'], effectivePermissions: ['simulation.manage'], workspace: 'ADMIN', profile: { fullName: 'Admin' } } } }));
  await page.route('**/api/backend/simulation/ai-routing-lab/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const respond = (data: unknown) => route.fulfill({ json: { success: true, statusCode: 200, data } });
    if (path.endsWith('/policies')) return respond([{ ...policy, ...(options.unavailable ? { available: false, availability: 'Missing Checkpoint', unavailableReason: 'candidate-v2/model-final.zip missing' } : {}) }, { ...policy, policyId: 'PROJECTED_WORKLOAD', displayName: 'Projected Workload', category: 'B — Non-learned policy', trainingRequirement: false }]);
    if (path.endsWith('/history')) return respond({ phases: [{ source: 'docs/phase-ai-6a-hospital-wide-lookahead.md', title: 'AI-6A — Hospital-Wide Lookahead', content: 'NO LOOKAHEAD IMPROVEMENT. 24 paired scenarios; 72 runs; no confirmation authorized.', sha256: 'fixture' }], artifacts: [], diagnostics: ['Retrospective oracle — diagnostic only'], conclusion: 'Retain SYSTEM under evaluated conditions.' });
    if (path.endsWith('/cancel')) { status = 'CANCELLED'; return respond({ status }); }
    if (path.endsWith('/runs') && route.request().method() === 'POST') {
      if (options.failure) return route.fulfill({ status: 503, json: { success: false, statusCode: 503, message: 'Inference worker unavailable' } });
      expect(route.request().postDataJSON().seed).toBe(90000001);
      return respond({ id: '11111111-1111-4111-8111-111111111112' });
    }
    if (path.endsWith('/decisions')) return respond({ total: 1, rows: [decision] });
    if (path.endsWith('/results')) return respond({ id: 'fixture', status: 'COMPLETED', result: { results: ['SYSTEM', 'CANDIDATE_PPO'].map(policyId => ({ policyId, metrics, completedServiceWaitObservations: 100, invalidActions: 0, totalRuntimeMs: 25, inferenceLatencyMs: policyId === 'SYSTEM' ? null : 1 })) } });
    if (!options.running && ++polls > 1 && status !== 'CANCELLED') status = 'COMPLETED';
    return respond({ id: 'fixture', status, progress: { fraction: status === 'COMPLETED' ? 1 : .5, trajectory: 'CANDIDATE_PPO' }, invalidActions: 0 });
  });
  await page.goto('/admin/ai-routing-lab');
}

test('results expose four KPI cards, mean and tail charts, descriptive tradeoffs and unavailable historical diagnostics', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await expect(page.getByRole('heading', { name: 'Paired results — descriptive demonstration' })).toBeVisible();
  await expect(page.getByText('Research Throughput', { exact: true })).toBeVisible();
  await expect(page.getByRole('figure', { name: 'Average Wait comparison', exact: true })).toBeVisible();
  await expect(page.getByRole('figure', { name: 'P95 Wait comparison', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Performance Tradeoffs' })).toBeVisible();
  await expect(page.getByText('N/A — this historical run did not record full-trajectory diagnostics.', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Decision filter').locator('option[value="fallback"]')).toHaveCount(1);
  await expect(page.getByLabel('Decision filter').locator('option[value="missing"]')).toHaveCount(1);
  const completed = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Completed Patients', exact: true }) });
  await expect(completed.getByRole('cell').first()).toHaveText('20');
});

test('admin navigation and all three tabs expose availability and recorded history', async ({ page }) => {
  await setup(page);
  await expect(page.getByRole('heading', { name: 'AI Routing Lab', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'AI Routing Lab' })).toBeVisible();
  await page.getByRole('tab', { name: 'Models', exact: true }).click();
  await expect(page.getByText('Training', { exact: true })).toBeVisible();
  await expect(page.getByText('Ready for Inference', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Research History' }).click();
  await page.getByText('Read source report').click();
  await expect(page.getByRole('tabpanel').locator('details[open]').getByText(/NO LOOKAHEAD IMPROVEMENT/)).toBeVisible();
  await page.getByRole('tab', { name: 'Live Simulation' }).click();
  await page.getByLabel('Research routing policy').selectOption('PROJECTED_WORKLOAD');
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeEnabled();
});
test('missing checkpoint disables execution and explains why', async ({ page }) => {
  await setup(page, { unavailable: true });
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeDisabled();
  await expect(page.getByText('candidate-v2/model-final.zip missing')).toBeVisible();
  await page.getByLabel('Research routing policy').selectOption('PROJECTED_WORKLOAD');
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeEnabled();
});
test('start, progress, completed metrics and state-labelled decisions', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await expect(page.getByRole('progressbar', { name: 'Simulation progress' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Paired results/ })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'AI Inference Latency (mean/decision)' })).toBeVisible();
  await page.getByText(/CANDIDATE_PPO #1/).click();
  await expect(page.getByText('Counterfactual SYSTEM on research current state:')).toBeVisible();
  await expect(page.getByText(/Valid-action mask: Valid/)).toBeVisible();
  await page.screenshot({ path: 'test-results/ai-routing-lab-ui.png', fullPage: true });
});
test('cancellation releases the start control', async ({ page }) => {
  await setup(page, { running: true });
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await page.getByRole('button', { name: 'Cancel simulation' }).click();
  await expect(page.getByRole('status')).toContainText('CANCELLED');
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeEnabled();
});
test('errors are visible and allow another attempt', async ({ page }) => {
  await setup(page, { failure: true });
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Inference worker unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeEnabled();
});
test('invalid seed and patient counts prevent submission', async ({ page }) => {
  await setup(page);
  await page.getByLabel('Patients (1–200)').fill('201');
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeDisabled();
  await page.getByLabel('Patients (1–200)').fill('20');
  await page.getByLabel('Demonstration seed (90000000–99999999)').fill('20261001');
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeDisabled();
});

test('offline polling has an explicit unknown state and prevents a new submission', async ({ page }) => {
  await setup(page, { running: true });
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await expect(page.getByRole('progressbar', { name: 'Simulation progress' })).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'Connection interrupted' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Simulation progress' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeDisabled();
  await page.context().setOffline(false);
  await expect(page.getByRole('button', { name: 'Cancel simulation' })).toBeVisible();
});

test('duplicate click events submit only one job', async ({ page }) => {
  await setup(page);
  let starts = 0;
  page.on('request', request => { if (request.method() === 'POST' && request.url().endsWith('/simulation/ai-routing-lab/runs')) starts++; });
  await expect(page.getByRole('button', { name: 'Start paired simulation' })).toBeEnabled();
  await page.getByRole('button', { name: 'Start paired simulation' }).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await expect(page.getByRole('heading', { name: /Paired results/ })).toBeVisible();
  expect(starts).toBe(1);
});

test('backend transport failure is visible without a false completed state', async ({ page }) => {
  await setup(page);
  await page.route('**/api/backend/simulation/ai-routing-lab/runs', route => route.abort('connectionrefused'));
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /fetch|network/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Paired results/ })).toHaveCount(0);
});

test('workflow and processing profile options show localized labels and submit unchanged machine values', async ({ page }) => {
  let submitted: Record<string, unknown> | undefined;
  page.on('request', request => { if (request.method() === 'POST' && request.url().endsWith('/ai-routing-lab/runs')) submitted = request.postDataJSON(); });
  await setup(page);
  const workflow = page.locator('#lab-workflow option');
  await expect(workflow).toHaveText(['Independent', 'Sequential', 'Partial Dependency']);
  expect(await workflow.evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))).toEqual(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL']);
  const profile = page.locator('#lab-profile option');
  await expect(profile).toHaveText(['Homogeneous Services', 'Heterogeneous Services']);
  expect(await profile.evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))).toEqual(['HOMOGENEOUS', 'HETEROGENEOUS']);
  await page.locator('#lab-workflow').selectOption('SEQUENTIAL');
  await page.locator('#lab-profile').selectOption('HETEROGENEOUS');
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  await expect.poll(() => submitted).toMatchObject({ workflow: 'SEQUENTIAL', processingProfile: 'HETEROGENEOUS' });
});

test('Vietnamese workflow and profile labels keep the same machine values', async ({ page }) => {
  await page.context().addCookies([{ name: 'hm_locale', value: 'vi', url: 'http://localhost:3001' }]);
  await setup(page);
  await expect(page.locator('#lab-workflow option')).toHaveText(['Độc lập', 'Tuần tự', 'Phụ thuộc một phần']);
  await expect(page.locator('#lab-profile option')).toHaveText(['Dịch vụ đồng nhất', 'Dịch vụ không đồng nhất']);
  expect(await page.locator('#lab-workflow option').evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))).toEqual(['INDEPENDENT', 'SEQUENTIAL', 'PARTIAL']);
});
