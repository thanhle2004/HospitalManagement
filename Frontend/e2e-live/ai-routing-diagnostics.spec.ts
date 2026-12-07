import { test, expect } from '@playwright/test';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import type { LabRun, LabPolicy, Decision } from '../src/features/ai-routing-lab/api';

const root = resolve(__dirname, '../..'), output = resolve(root, 'artifacts/ui-ai-3');
const backendRequire = createRequire(resolve(root, 'Backend/package.json'));
const env = backendRequire('dotenv').parse(readFileSync(resolve(root, 'Backend/.env')));
test('real authenticated results and policy diagnostics', async ({ page }) => {
  test.setTimeout(600000); mkdirSync(output, { recursive: true });
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(process.env.AI_LAB_DEMO_EMAIL || env.SEED_ADMIN_EMAIL);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.AI_LAB_DEMO_PASSWORD || env.SEED_ADMIN_PASSWORD);
  const loginResponse = page.waitForResponse(r => r.url().endsWith('/api/session') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const signedIn = await loginResponse;
  if (!signedIn.ok()) { await page.getByLabel('Mật khẩu', { exact: true }).fill(''); }
  expect(signedIn.status(), 'Normal configured Admin login').toBe(200);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/ai-routing-lab');
  const prefix = '/api/backend/simulation/ai-routing-lab';
  const get = async <T,>(path: string): Promise<T> => { const response = await page.request.get(`${prefix}${path}`); expect(response.ok()).toBe(true); return (await response.json()).data; };
  await expect.poll(async () => (await get<LabPolicy[]>('/policies')).filter(p => p.available).length, { timeout: 180000 }).toBe(8);
  const runs: LabRun[] = [], screenshots: string[] = [];
  const shot = async (name: string) => { await page.screenshot({ path: resolve(output, `${name}.png`), fullPage: true }); screenshots.push(`${name}.png`); };
  for (const policyId of ['INITIAL_PPO', 'CANDIDATE_PPO', 'CANDIDATE_VALUE', 'RESIDUAL_WORKLOAD_ETA', 'PROJECTED_WORKLOAD', 'CONDITIONAL_RR_SYSTEM', 'LOOKAHEAD_2', 'LOOKAHEAD_3']) {
    await page.getByLabel('Research routing policy').selectOption(policyId);
    await page.getByLabel('Patients (1–200)').fill('20');
    await page.getByLabel('Demonstration seed (90000000–99999999)').fill('90003011');
    const accepted = page.waitForResponse(r => r.url().endsWith(`${prefix}/runs`) && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Start paired simulation' }).click();
    const response = await accepted; expect(response.status()).toBe(201); const id = (await response.json()).data.id;
    await expect.poll(async () => (await get<LabRun>(`/runs/${id}`)).status, { timeout: 180000, intervals: [750] }).toBe('COMPLETED');
    const run = await get<LabRun>(`/runs/${id}/results`); runs.push(run);
    const research = run.result!.results[1]; expect(research.diagnostics?.totalDecisions).toBe(100); expect(research.diagnostics?.missingDiagnostics).toBe(0);
    await expect(page.getByRole('heading', { name: 'Decision Summary', exact: true })).toBeVisible();
    await expect(page.getByRole('figure', { name: 'Average Wait comparison', exact: true })).toBeVisible();
    await expect(page.getByRole('figure', { name: 'P95 Wait comparison', exact: true })).toBeVisible();
    for (const filter of ['agreement', 'disagreement', 'fallback', 'missing', 'invalid']) {
      const data = await get<{total: number; rows: Decision[]}>(`/runs/${id}/decisions?filter=${filter}&trajectory=research`);
      expect(data.rows.length).toBeLessThanOrEqual(20);
      if (filter === 'agreement') expect(data.total).toBe(research.diagnostics?.agreements);
      if (filter === 'disagreement') expect(data.total).toBe(research.diagnostics?.disagreements);
      if (filter === 'missing' || filter === 'invalid') expect(data.total).toBe(0);
      if (filter === 'fallback') expect(data.rows.every(r => r.diagnostics?.explicitFallback === true)).toBe(true);
      expect(data.rows.every(r => r.observation && r.observableStateHash)).toBe(true);
    }
    if (policyId === 'CANDIDATE_PPO') { await shot('updated-results-dashboard'); await page.getByRole('figure', { name: 'Average Wait comparison', exact: true }).screenshot({ path: resolve(output, 'mean-wait.png') }); await page.getByRole('figure', { name: 'P95 Wait comparison', exact: true }).screenshot({ path: resolve(output, 'p95-wait.png') }); screenshots.push('mean-wait.png', 'p95-wait.png'); }
    if (['CANDIDATE_VALUE', 'CONDITIONAL_RR_SYSTEM', 'LOOKAHEAD_2', 'LOOKAHEAD_3'].includes(policyId)) {
      await page.getByLabel('Trajectory', { exact: true }).selectOption('research');
      await expect(page.getByText(`${policyId} #1`, { exact: false }).first()).toBeVisible();
      await page.locator('details > summary').filter({ hasText: `${policyId} #1 ·` }).first().click();
      await shot(policyId.toLowerCase());
    }
    if (policyId === 'LOOKAHEAD_3') {
      await page.getByRole('region', { name: 'Decision Summary', exact: true }).screenshot({ path: resolve(output, 'decision-summary.png') }); screenshots.push('decision-summary.png');
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      await shot('mobile-results'); await page.setViewportSize({ width: 1280, height: 900 });
    }
    console.log(`[real diagnostics] ${policyId}: PASS`);
    writeFileSync(resolve(output, 'browser-evidence.json'), JSON.stringify({ authenticated: true, mockedResponses: false, cookieInjection: false, runs, screenshots, verifiedAt: new Date().toISOString() }, null, 2));
  }
  const a = runs.find(r => r.config.policyId === 'LOOKAHEAD_2')!, b = runs.find(r => r.config.policyId === 'LOOKAHEAD_3')!;
  expect(a.result!.scenarioHash).toBe(b.result!.scenarioHash);
  // Verify full-run counters are not limited to the explorer's retained 100 rows.
  await page.getByLabel('Research routing policy').selectOption('CANDIDATE_VALUE');
  await page.getByLabel('Patients (1–200)').fill('100');
  await page.getByLabel('Demonstration seed (90000000–99999999)').fill('90003012');
  const accepted = page.waitForResponse(r => r.url().endsWith(`${prefix}/runs`) && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Start paired simulation' }).click();
  const response = await accepted; expect(response.status()).toBe(201); const id = (await response.json()).data.id;
  await expect.poll(async () => (await get<LabRun>(`/runs/${id}`)).status, { timeout: 180000, intervals: [750] }).toBe('COMPLETED');
  const medium = await get<LabRun>(`/runs/${id}/results`); runs.push(medium);
  expect(medium.result!.results[1].diagnostics?.totalDecisions).toBe(500);
  const sample = await get<{ total: number }>(`/runs/${id}/decisions?trajectory=research`); expect(sample.total).toBe(100);
  await expect(page.getByRole('region', { name: 'Decision Summary', exact: true }).getByText('500', { exact: true }).first()).toBeVisible();
  await shot('candidate-value-100-patients');
  writeFileSync(resolve(output, 'browser-evidence.json'), JSON.stringify({ authenticated: true, mockedResponses: false, cookieInjection: false, runs, screenshots, verifiedAt: new Date().toISOString() }, null, 2));
});
