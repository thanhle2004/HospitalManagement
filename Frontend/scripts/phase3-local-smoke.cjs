/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS browser smoke CLI. */
// Local live-app smoke: no patient registration, QR check-in or Firebase calls.
const { chromium, expect } = require('@playwright/test');
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const out = resolve(__dirname, '../../artifacts/phase3-preparation');
const credentials = JSON.parse(readFileSync(resolve(out, 'private-demo-accounts.json'), 'utf8')).credentials;
const origin = 'http://localhost:3001';
const assert = (value, message) => { if (!value) throw Error(message); };
const report = { startedAt: new Date().toISOString(), liveLocalBackend: true, firebaseCalls: false, physicalCameraTest: false, clinicalMutations: false, scanners: [], staff: [] };
async function json(response, label) {
  assert(response.ok(), `${label} HTTP ${response.status()}`);
  const body = await response.json(); assert(body.success, `${label} envelope failed`); return body.data;
}
async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] });
  try {
    const context = await browser.newContext();
    await context.route('**/*', route => ['localhost','127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
    for (const c of credentials.filter(c => c.kind === 'SCANNER')) {
      const response = await context.request.post(`${origin}/api/scanner/login`, { headers: { Origin: origin }, data: { code: c.login, secret: c.secret } });
      const token = (await json(response, 'Scanner login')).accessToken;
      const meResponse = await context.request.get(`${origin}/api/scanner/me`, { headers: { Authorization: `Bearer ${token}` } });
      const me = await json(meResponse, 'Scanner identity');
      assert(me.code === c.login && me.room.roomNumber === c.room, 'Scanner bound-room mismatch');
      assert(meResponse.headers()['cache-control'].includes('no-store'), 'Scanner identity cache policy');
      report.scanners.push({ code: me.code, room: me.room.roomNumber, login: 'PASS' });
    }
    await context.close();
    for (const login of ['admin@hospital.local','doctor.tn01@hospital.local','nurse.demo@hospital.local']) {
      const c = credentials.find(c => c.login === login);
      const staffContext = await browser.newContext();
      const page = await staffContext.newPage();
      let session;
      if (c.kind !== 'NURSE') {
        await page.goto(`${origin}/login`);
        await page.getByLabel('Email', { exact: true }).fill(c.login);
        await page.getByLabel('Mật khẩu', { exact: true }).fill(c.secret);
        await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
        await page.waitForURL(`${origin}/${c.kind === 'ADMIN' ? 'admin' : 'doctor'}`);
        session = await json(await staffContext.request.get(`${origin}/api/session`), 'Staff current session');
      } else {
        session = await json(await staffContext.request.post(`${origin}/api/session`, { headers: { Origin: origin }, data: { email: c.login, password: c.secret } }), 'Nurse login');
      }
      assert(session.effectiveRoles.includes(c.kind), 'Staff effective role mismatch');
      if (c.kind === 'ADMIN') {
        const flows = await json(await staffContext.request.get(`${origin}/api/backend/flows`), 'Admin service listing');
        assert(flows.length === 5, 'Expected five seeded services');
        const policy = await json(await staffContext.request.get(`${origin}/api/backend/admin/lifecycle-policy`), 'Lifecycle read authorization');
        assert(!policy.policyEnabled && !policy.expirationSchedulerEnabled, 'Lifecycle unexpectedly active');
      }
      if (c.kind === 'DOCTOR') {
        const duties = await json(await staffContext.request.get(`${origin}/api/backend/doctor/duty-assignments`), 'Doctor duties');
        const queue = await json(await staffContext.request.get(`${origin}/api/backend/doctor/queue`), 'Doctor queue');
        assert(duties.length === 1 && duties[0].room.roomNumber === 'TN01' && duties[0].roomConfirmedAt, 'Doctor confirmed duty mismatch');
        assert(queue.length === 0, 'Doctor queue not empty');
        await expect(page.getByText('TN01', { exact: false }).first()).toBeVisible();
      }
      if (c.kind === 'NURSE') assert(session.effectivePermissions.includes('visits.resume.hospital'), 'Nurse demo permission missing');
      report.staff.push({ login: c.login, role: c.kind, loginVerified: true, workspace: session.workspace });
      const logout = await staffContext.request.delete(`${origin}/api/session`, { headers: { Origin: origin } });
      assert(logout.status() === 204, 'Staff logout failed');
      await staffContext.close();
    }
    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await mobile.route('**/*', route => ['localhost','127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
    const page = await mobile.newPage();
    await page.goto(`${origin}/scanner`);
    const c = credentials.find(c => c.login === 'QR-TN01');
    await page.getByLabel('Device Code').fill(c.login);
    await page.getByLabel('Secret', { exact: true }).fill(c.secret);
    await page.getByRole('button', { name: 'Đăng nhập thiết bị' }).click();
    await expect(page.getByText('Phòng TN01', { exact: false }).first()).toBeVisible();
    await expect.poll(() => page.locator('video').evaluate(video => video.readyState)).toBeGreaterThanOrEqual(2);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Scanner mobile overflow');
    await page.getByRole('button', { name: 'Tạm dừng camera' }).click();
    await expect.poll(() => page.locator('video').evaluate(video => video.srcObject === null)).toBe(true);
    await page.getByRole('button', { name: 'Đăng xuất / Đổi thiết bị phòng' }).click();
    await expect(page.getByLabel('Secret', { exact: true })).toHaveValue('');
    await page.goto(`${origin}/patient/login`);
    await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
    for (const app of ['patient','scanner']) {
      const response = await mobile.request.get(`${origin}/${app}/manifest.webmanifest`);
      assert(response.ok(), `${app} manifest unavailable`);
      const manifest = await response.json();
      assert(manifest.start_url.startsWith(`/${app}`), `${app} entry mismatch`);
    }
    report.patientLoginRendered = true; report.manifests = 'PASS'; report.mobileScannerFakeCameraAndCleanup = 'PASS';
    await mobile.close();
    report.completedAt = new Date().toISOString(); report.status = 'PASS';
    writeFileSync(resolve(out, 'local-smoke.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
