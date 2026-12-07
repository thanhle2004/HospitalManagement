import { expect, test, type Page } from '@playwright/test';
import QRCode from 'qrcode';

const ok = (data: unknown) => ({ success: true, statusCode: 200, data });
const room = { id: 1, roomNumber: 'A101', name: 'Khám Nội' };
const identity = { id: 'scanner', code: 'QR-A101', name: 'Scanner A101', room };

async function camera(page: Page, denied = false) {
  const qr = await QRCode.toDataURL('synthetic-patient-token', { width: 400, margin: 4 });
  await page.addInitScript(({ qr, denied }) => {
    const state = window as unknown as { drawQr: (value: string | null) => Promise<void>; stops: number; constraints: unknown };
    state.stops = 0;
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async (constraints: unknown) => {
      state.constraints = constraints;
      if (denied) throw new DOMException('Denied', 'NotAllowedError');
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 640;
      const ctx = canvas.getContext('2d')!;
      let image: HTMLImageElement | null = null;
      state.drawQr = async (value) => {
        if (!value) { image = null; return; }
        const next = new Image(); next.src = value; await next.decode(); image = next;
      };
      await state.drawQr(qr);
      const draw = () => { ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 640, 640); if (image) ctx.drawImage(image, 120, 120, 400, 400); };
      draw();
      const timer = setInterval(draw, 50);
      const stream = canvas.captureStream(20);
      for (const track of stream.getTracks()) {
        const stop = track.stop.bind(track);
        track.stop = () => { state.stops++; clearInterval(timer); stop(); };
      }
      return stream;
    } });
  }, { qr, denied });
}

async function scannerLogin(page: Page) {
  await page.goto('/scanner');
  await page.getByLabel('Device Code').fill('QR-A101');
  await page.getByLabel('Secret', { exact: true }).fill('test-secret');
  await page.getByRole('button', { name: 'Đăng nhập thiết bị' }).click();
}

test('real QR decoder with canvas camera: login, single in-flight request, repeat suppression, recovery and cleanup', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await camera(page);
  let scans = 0;
  let release: (() => void) | undefined;
  await page.route('**/api/scanner/*', async (route) => {
    const action = route.request().url().split('/').pop();
    if (action === 'login') {
      expect(route.request().postDataJSON()).toEqual({ code: 'QR-A101', secret: 'test-secret' });
      return route.fulfill({ json: ok({ accessToken: 'memory-only-device-token' }) });
    }
    expect(route.request().headers().authorization).toBe('Bearer memory-only-device-token');
    if (action === 'me') return route.fulfill({ json: ok(identity) });
    scans++;
    expect(route.request().postDataJSON()).toEqual({ token: 'synthetic-patient-token' });
    await new Promise<void>((resolve) => { release = resolve; });
    return route.fulfill({ status: scans === 1 ? 201 : 409, json: scans === 1 ? ok({ roomId: 1, queuePosition: 2 }) : { success: false, statusCode: 409, message: 'Mã QR đã hết hạn' } });
  });
  await scannerLogin(page);
  await expect(page.getByText('Phòng A101 · Khám Nội')).toBeVisible();
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/scanner'))?.scope)).toBe('http://localhost:3102/scanner');
  expect(await page.evaluate(() => (window as unknown as { constraints: unknown }).constraints)).toEqual({ audio: false, video: { facingMode: { ideal: 'environment' } } });
  await expect.poll(() => scans).toBe(1);
  await page.waitForTimeout(2_200);
  expect(scans).toBe(1);
  release!();
  await expect(page.getByRole('status')).toContainText('Check-in thành công');
  await page.waitForTimeout(2_200);
  expect(scans).toBe(1);
  await page.evaluate(() => (window as unknown as { drawQr: (v: null) => Promise<void> }).drawQr(null));
  await page.waitForTimeout(2_200);
  const qr = await QRCode.toDataURL('synthetic-patient-token', { width: 400, margin: 4 });
  await page.evaluate((qr) => (window as unknown as { drawQr: (v: string) => Promise<void> }).drawQr(qr), qr);
  await expect.poll(() => scans).toBe(2);
  release!();
  await expect(page.getByRole('status')).toContainText('Mã QR đã hết hạn');
  await page.getByRole('button', { name: 'Tạm dừng camera' }).click();
  expect(await page.evaluate(() => (window as unknown as { stops: number }).stops)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Đăng xuất / Đổi thiết bị phòng' }).click();
  await expect(page.getByLabel('Secret', { exact: true })).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain('memory-only-device-token');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('camera permission denial has actionable feedback and retry', async ({ page }) => {
  await camera(page, true);
  await page.route('**/api/scanner/*', (route) => route.fulfill({ json: ok(route.request().url().endsWith('/login') ? { accessToken: 'test' } : identity) }));
  await scannerLogin(page);
  await expect(page.getByRole('status')).toContainText('Chưa được cấp quyền camera');
  await expect(page.getByRole('button', { name: 'Mở lại camera' })).toBeVisible();
});

test('camera acquired after logout is immediately released', async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as unknown as { releaseCamera: () => void; stops: number };
    state.stops = 0;
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: () => new Promise<MediaStream>((resolve) => {
      state.releaseCamera = () => {
        const canvas = document.createElement('canvas');
        const stream = canvas.captureStream();
        for (const track of stream.getTracks()) {
          const stop = track.stop.bind(track);
          track.stop = () => { state.stops++; stop(); };
        }
        resolve(stream);
      };
    }) });
  });
  await page.route('**/api/scanner/*', (route) => route.fulfill({ json: ok(route.request().url().endsWith('/login') ? { accessToken: 'test' } : identity) }));
  await scannerLogin(page);
  await expect(page.getByText('Đang mở camera…')).toBeVisible();
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as { releaseCamera?: () => void }).releaseCamera)).toBe('function');
  await page.getByRole('button', { name: 'Đăng xuất / Đổi thiết bị phòng' }).click();
  await page.evaluate(() => (window as unknown as { releaseCamera: () => void }).releaseCamera());
  await expect.poll(() => page.evaluate(() => (window as unknown as { stops: number }).stops)).toBeGreaterThan(0);
});

test('invalid device login stays signed out', async ({ page }) => {
  await page.route('**/api/scanner/login', (route) => route.fulfill({ status: 401, json: { success: false, statusCode: 401, message: 'Code hoặc secret không đúng' } }));
  await scannerLogin(page);
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Code hoặc secret không đúng');
  await expect(page.getByLabel('Secret', { exact: true })).toHaveValue('');
});

for (const scenario of [
  { status: 404, message: 'Mã QR không tồn tại' },
  { status: 403, message: 'Thiết bị không được phép check-in tại phòng này' },
  { status: 409, message: 'Đã quá hạn check-in' },
  { status: 401, message: 'Phiên thiết bị không còn hiệu lực' },
  { status: 0, message: 'Lỗi mạng' },
]) {
  test(`scanner handles ${scenario.status}: ${scenario.message}`, async ({ page }) => {
    await camera(page);
    await page.route('**/api/scanner/*', (route) => {
      if (route.request().url().endsWith('/login')) return route.fulfill({ json: ok({ accessToken: 'test' }) });
      if (route.request().url().endsWith('/me')) return route.fulfill({ json: ok(identity) });
      if (!scenario.status) return route.abort('internetdisconnected');
      return route.fulfill({ status: scenario.status, json: { success: false, statusCode: scenario.status, message: scenario.message } });
    });
    await scannerLogin(page);
    if (scenario.status === 401) {
      await expect(page.getByRole('main').getByRole('alert')).toContainText('Phiên thiết bị đã hết hạn');
      expect(await page.evaluate(() => (window as unknown as { stops: number }).stops)).toBeGreaterThan(0);
    } else {
      await expect(page.getByRole('status')).toContainText(scenario.message);
      await page.getByRole('button', { name: 'Đăng xuất / Đổi thiết bị phòng' }).click();
      expect(await page.evaluate(() => (window as unknown as { stops: number }).stops)).toBeGreaterThan(0);
    }
  });
}

test('doctor sees checked-in queue, starts, completes and refreshes queue (mock APIs)', async ({ page, context }) => {
  await context.addCookies([{ name: 'hm_staff_access', value: 'mock', url: 'http://localhost:3102' }]);
  let state = 'CHECKED_IN'; let queueReads = 0;
  await page.route('**/api/session', (route) => route.fulfill({ json: ok({
    id: 'doctor', email: 'doctor@test.local', role: 'DOCTOR', status: 'ACTIVE', createdAt: '2026-01-01T00:00:00Z',
    profile: { fullName: 'Test Doctor' }, effectiveRoles: ['DOCTOR'], effectivePermissions: [], workspace: 'DOCTOR',
  }) }));
  await page.route('**/api/backend/doctor/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/duty-assignments')) return route.fulfill({ json: ok([{ id: 1, startTime: '2020-01-01T00:00:00Z', endTime: null, roomConfirmedAt: '2020-01-01T00:00:00Z', doctor: { id: 'doctor', email: 'doctor@test.local', fullName: 'Test Doctor' }, room }]) });
    if (url.endsWith('/start')) { state = 'IN_PROGRESS'; return route.fulfill({ json: ok({ visitAssignmentId: 1, status: state }) }); }
    if (url.endsWith('/complete')) { state = 'COMPLETED'; return route.fulfill({ json: ok({ visitAssignmentId: 1, status: state }) }); }
    queueReads++;
    return route.fulfill({ json: ok(state === 'COMPLETED' ? [] : [{ queueEntryId: 1, position: 1, visitAssignmentId: 1, visitStepId: 1, status: state, room, roomType: { id: 1, name: 'Khám Nội' }, patient: { id: 'patient', fullName: 'Demo Patient', phone: '0900000000' }, checkedInAt: new Date().toISOString() }]) });
  });
  await page.goto('/doctor');
  await expect(page.getByText('Demo Patient').first()).toBeVisible();
  await page.getByRole('button', { name: 'Bắt đầu khám', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Hoàn thành lượt khám', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Hoàn thành lượt khám', exact: true }).click();
  await expect(page.getByText('Demo Patient')).toHaveCount(0);
  expect(queueReads).toBeGreaterThanOrEqual(3);
});

test('patient mobile QR, deadline, suspension, resume, next room and completion (mock lifecycle API)', async ({ page, context }) => {
  await context.addCookies([{ name: 'hm_patient_access', value: 'mock', url: 'http://localhost:3102' }]);
  await page.setViewportSize({ width: 390, height: 844 });
  let status = 'WAITING'; let stepId = 1; let version = 0;
  let expiry = new Date(Date.now() + 10_000).toISOString();
  const profile = { id: 'p', fullName: 'Test Patient', phone: '0900000000', patientType: { id: 1, code: 'STANDARD', name: 'Thường' } };
  await page.route('**/api/patient/session', (route) => route.fulfill({ json: ok(profile) }));
  await page.route('**/api/patient/backend/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/resume')) {
      expect(route.request().postDataJSON()).toEqual({ expectedLifecycleVersion: version });
      status = 'WAITING'; stepId = 2; version++;
      return route.fulfill({ json: ok({ applied: true }) });
    }
    if (url.endsWith('/lifecycle')) return route.fulfill({ json: ok({ visitId: 'visit', status, lifecycleVersion: version, serverTime: new Date().toISOString(), canResume: status === 'SUSPENDED', canCancel: status === 'WAITING', currentAssignment: status === 'WAITING' ? { id: stepId, visitStepId: stepId, status: 'WAITING', qrAvailable: true, qrExpiresAt: expiry, checkInDeadlineAt: expiry, deadlineElapsed: false, room } : null }) });
    if (url.endsWith('/visits/me/visit')) return route.fulfill({ json: ok({ id: 'visit', patientId: 'p', status, flow: { id: 1, code: 'GENERAL', name: 'Khám tổng quát' }, createdAt: new Date().toISOString(), startedAt: null, completedAt: null, cancelledAt: null, steps: [1, 2].map((id) => ({ id, code: `S${id}`, status: status === 'COMPLETED' || id < stepId ? 'COMPLETED' : id === stepId ? 'ASSIGNED' : 'LOCKED', isOptional: false, isAdHoc: false, displayOrder: id, roomType: { id, name: `Bước ${id}` }, dependsOn: [], completedAt: null, assignment: id === stepId ? { room: { ...room, roomNumber: id === 1 ? 'A101' : 'A102' }, qrToken: `synthetic-token-${id}`, qrExpiresAt: expiry } : null })) }) });
    return route.fulfill({ json: ok([]) });
  });
  await page.goto('/patient/visits/visit');
  await expect(page.getByAltText('Mã QR check-in phòng khám')).toBeVisible();
  await expect(page.getByText(/Hạn check-in:/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByAltText('Mã QR check-in phòng khám')).toHaveCount(0, { timeout: 13_000 });
  expiry = new Date(Date.now() + 60_000).toISOString();
  status = 'SUSPENDED'; version++;
  await expect(page.getByRole('button', { name: 'Tiếp tục lượt khám' })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByAltText('Mã QR check-in phòng khám')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tiếp tục lượt khám' }).click();
  await expect(page.getByText('Phòng A102 · Khám Nội').first()).toBeVisible();
  await expect(page.getByAltText('Mã QR check-in phòng khám')).toBeVisible();
  status = 'COMPLETED'; version++;
  await expect(page.getByRole('heading', { name: 'Lượt khám đã hoàn tất' })).toBeVisible({ timeout: 12_000 });
  await expect(page.getByAltText('Mã QR check-in phòng khám')).toHaveCount(0);
});

test('scanner manifest is separate and proxy rejects arbitrary actions and foreign mutations', async ({ request }) => {
  const manifest = await (await request.get('/scanner/manifest.webmanifest')).json();
  expect(manifest.id).toBe('/scanner/');
  expect(manifest.start_url).toBe('/scanner');
  expect((await request.get('/api/scanner/arbitrary')).status()).toBe(404);
  expect((await request.post('/api/scanner/login', { headers: { origin: 'https://foreign.invalid' }, data: {} })).status()).toBe(403);
  expect((await request.get('/scanner-sw.js')).headers()['cache-control']).toContain('no-store');
});

test('patient cancellation confirms and submits the current lifecycle version', async ({ page, context }) => {
  await context.addCookies([{ name: 'hm_patient_access', value: 'mock', url: 'http://localhost:3102' }]);
  let cancelled = false;
  await page.route('**/api/patient/session', (route) => route.fulfill({ json: ok({ id: 'p', fullName: 'Test Patient', phone: '0900000000' }) }));
  await page.route('**/api/patient/backend/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/cancel')) {
      expect(route.request().postDataJSON()).toEqual({ expectedLifecycleVersion: 7, reasonCode: 'PATIENT_LEFT' });
      cancelled = true; return route.fulfill({ json: ok({ applied: true }) });
    }
    if (url.endsWith('/lifecycle')) return route.fulfill({ json: ok({ status: cancelled ? 'CANCELLED' : 'WAITING', lifecycleVersion: cancelled ? 8 : 7, serverTime: new Date().toISOString(), canCancel: !cancelled, canResume: false, currentAssignment: null }) });
    return route.fulfill({ json: ok({ id: 'cancel-visit', status: cancelled ? 'CANCELLED' : 'WAITING', flow: { id: 1, code: 'TEST', name: 'Khám thử' }, steps: [] }) });
  });
  await page.goto('/patient/visits/cancel-visit');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Huỷ lượt khám', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lượt khám đã huỷ' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Huỷ lượt khám', exact: true })).toHaveCount(0);
});

test('patient selects a dependent package and registers one Visit on mobile (mock APIs)', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addCookies([{ name: 'hm_patient_access', value: 'mock', url: 'http://localhost:3102' }]);
  let registrations = 0;
  const service = { id: 1, code: 'DEMO', name: 'Gói khám demo', description: 'Hai bước khám', stepCount: 2,
    steps: [1, 2].map((id) => ({ id, code: `S${id}`, displayOrder: id, isOptional: false, roomType: { id, name: `Phòng ${id}` }, dependsOn: id === 2 ? [1] : [] })) };
  const visit = { id: 'new-visit', status: 'WAITING', flow: service, steps: [], createdAt: new Date().toISOString() };
  await page.route('**/api/patient/session', (route) => route.fulfill({ json: ok({ id: 'p', fullName: 'Test Patient', phone: '0900000000' }) }));
  await page.route('**/api/patient/backend/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/patient/flows')) return route.fulfill({ json: ok([service]) });
    if (url.endsWith('/patient/flows/1')) return route.fulfill({ json: ok(service) });
    if (url.endsWith('/visits/me')) return route.fulfill({ json: ok(registrations ? [visit] : []) });
    if (url.endsWith('/visits') && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({ flowId: 1 }); registrations++;
      return route.fulfill({ status: 201, json: ok(visit) });
    }
    if (url.endsWith('/lifecycle')) return route.fulfill({ json: ok({ status: 'WAITING', lifecycleVersion: 0, serverTime: new Date().toISOString(), canCancel: false, canResume: false, currentAssignment: null }) });
    return route.fulfill({ json: ok(visit) });
  });
  await page.goto('/patient/services');
  await page.getByRole('link').filter({ hasText: 'Gói khám demo' }).click();
  await expect(page.getByText('Mở sau: Phòng 1')).toBeVisible();
  await page.getByRole('button', { name: 'Đăng ký dịch vụ này' }).click();
  await page.getByRole('button', { name: 'Xác nhận đăng ký', exact: true }).click();
  await expect(page).toHaveURL(/\/patient\/visits\/new-visit$/);
  expect(registrations).toBe(1);
});
