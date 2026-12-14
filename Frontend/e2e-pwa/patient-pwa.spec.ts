import { chromium, expect, test } from '@playwright/test';

// These scenarios assert the Vietnamese patient UI; the language is a presentation
// cookie only (English is the default, covered by the dedicated test at the end).
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: 'hm_locale', value: 'vi', url: 'http://localhost:3101' }]);
});

test('session bootstrap, refresh, QR rendering and logout retain existing behavior (mock APIs)', async ({ page, context }) => {
  let loggedIn = true;
  let logoutCalls = 0;
  const profile = {
    id: 'pwa-test', fullName: 'Patient PWA Test', phone: '0900000000',
    gender: null, birthday: null, email: null, address: null, identityNumber: null, emergencyContact: null,
    patientType: { id: 1, code: 'STANDARD', name: 'Bệnh nhân thường' }, createdAt: '2026-01-01T00:00:00Z',
  };
  await context.addCookies([{ name: 'hm_patient_access', value: 'mock-only', url: 'http://localhost:3101' }]);
  await context.route('**/api/patient/session', async (route) => {
    if (route.request().method() === 'DELETE') {
      loggedIn = false;
      logoutCalls++;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: loggedIn ? 200 : 401, json: loggedIn
      ? { success: true, statusCode: 200, data: profile }
      : { success: false, statusCode: 401, message: 'Chưa đăng nhập' } });
  });
  await context.route('**/api/patient/backend/**', async (route) => {
    if (route.request().url().endsWith('/lifecycle')) return route.fulfill({ json: { success: true, statusCode: 200, data: {
      visitId: 'pwa-visit', status: 'WAITING', lifecycleVersion: 0, serverTime: new Date().toISOString(), canResume: false, canCancel: false,
      currentAssignment: { visitStepId: 1, status: 'WAITING', qrAvailable: true, qrExpiresAt: '2099-01-01T00:00:00Z', checkInDeadlineAt: null, deadlineElapsed: false },
    } } });
    const data = route.request().url().endsWith('/visits/me/pwa-visit') ? {
      id: 'pwa-visit', status: 'WAITING', patientId: profile.id,
      flow: { id: 1, code: 'GENERAL_CHECKUP', name: 'Khám tổng quát' },
      createdAt: '2026-01-01T00:00:00Z', startedAt: null, completedAt: null, cancelledAt: null,
      steps: [{ id: 1, code: 'INTERNAL', status: 'ASSIGNED', isOptional: false, isAdHoc: false, displayOrder: 1,
        roomType: { id: 1, name: 'Nội tổng quát' }, dependsOn: [], completedAt: null,
        assignment: { room: { id: 1, roomNumber: 'QA101', name: 'Phòng QA' }, qrToken: 'pwa-test-qr-not-a-real-token', qrExpiresAt: '2099-01-01T00:00:00Z' } }],
    } : [];
    return route.fulfill({ json: { success: true, statusCode: 200, data } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/patient/login');
  await expect(page).toHaveURL(/\/patient$/);
  await expect(page.getByRole('heading', { name: 'Hôm nay bạn cần gì?' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Hôm nay bạn cần gì?' })).toBeVisible();
  await page.goto('/patient/visits/pwa-visit');
  await expect(page.getByAltText('Mã QR check-in phòng khám')).toBeVisible();
  await expect(page.getByText('Phòng QA101 · Phòng QA').first()).toBeVisible();
  const cacheUrls = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    return (await (await caches.open('smart-hospital-patient-static-v2')).keys()).map((request) => request.url);
  });
  expect(cacheUrls.every((url) => new URL(url).pathname.startsWith('/patient-pwa/v2/'))).toBe(true);
  await page.getByRole('link', { name: 'Cá nhân', exact: true }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/patient\/login$/);
  await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  expect(logoutCalls).toBe(1);
  await context.clearCookies();
  await page.goto('/patient/profile');
  await expect(page).toHaveURL(/\/patient\/login$/);
});

test('patient manifest, icons, metadata and scoped worker; staff unaffected', async ({ page, request }, testInfo) => {
  await page.goto('/patient/login');
  await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/patient/manifest.webmanifest');
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Smart Hospital');
  const manifestResponse = await request.get('/patient/manifest.webmanifest');
  expect(manifestResponse.ok()).toBeTruthy();
  const manifest = await manifestResponse.json();
  expect(manifest).toMatchObject({ name: 'Smart Hospital', start_url: '/patient/login', scope: '/patient', display: 'standalone', orientation: 'portrait' });
  for (const icon of [...manifest.icons, { src: '/patient-pwa/v2/apple-touch-icon.png', sizes: '180x180' }]) {
    const response = await request.get(icon.src);
    expect(response.status()).toBe(200);
    const png = await response.body();
    const [width, height] = icon.sizes.split('x').map(Number);
    expect(png.readUInt32BE(16)).toBe(width);
    expect(png.readUInt32BE(20)).toBe(height);
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toContain('/patient-sw.js');
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toBe('http://localhost:3101/patient');
  const devtools = await page.context().newCDPSession(page);
  const browserManifest = await devtools.send('Page.getAppManifest');
  expect(browserManifest.errors).toEqual([]);
  const eligibility = await devtools.send('Page.getInstallabilityErrors');
  await testInfo.attach('desktop-chromium-installability', { body: JSON.stringify(eligibility, null, 2), contentType: 'application/json' });
  // Playwright's isolated contexts are incognito, where native install is
  // intentionally unavailable. Fail on every other installability error.
  expect(eligibility.installabilityErrors.filter((error) => error.errorId !== 'in-incognito')).toEqual([]);
  await devtools.detach();
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Đăng nhập hệ thống' })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
});

test('desktop installability in a fresh non-incognito profile (no native install)', async ({}, testInfo) => {
  const context = await chromium.launchPersistentContext(testInfo.outputPath('installability-profile'), {
    channel: process.env.PWA_BROWSER_CHANNEL,
    headless: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('http://localhost:3101/patient/login');
    await page.evaluate(() => navigator.serviceWorker.ready);
    const devtools = await context.newCDPSession(page);
    const result = await devtools.send('Page.getInstallabilityErrors');
    await testInfo.attach('normal-profile-installability', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
    expect(result.installabilityErrors).toEqual([]);
    await devtools.detach();
  } finally {
    await context.close();
  }
});

test('offline navigation shows only generic fallback and safe cache entries', async ({ page, context }) => {
  await page.goto('/patient/login');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await expect(page.getByRole('heading', { name: 'Cần kết nối mạng' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Cần kết nối mạng' })).toBeVisible();
  const urls = await page.evaluate(async () => {
    const cache = await caches.open('smart-hospital-patient-static-v2');
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });
  expect(urls).toHaveLength(5);
  expect(urls.every((url) => url.startsWith('/patient-pwa/v2/'))).toBe(true);
  await context.setOffline(false);
  await page.getByRole('link', { name: 'Thử kết nối lại' }).click();
  await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
});

test('iOS guidance is dismissible and stays dismissed on reload (emulation)', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1' });
  });
  await page.goto('/patient/login');
  await page.getByRole('button', { name: 'Thêm Smart Hospital vào màn hình chính' }).click();
  await expect(page.getByRole('dialog')).toContainText('Chia sẻ');
  await page.screenshot({ path: testInfo.outputPath('ios-install-guidance.png') });
  await page.getByRole('button', { name: 'Đã hiểu' }).click();
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
});

test('standalone mode hides install guidance (emulation)', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
    Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Safari' });
  });
  await page.goto('/patient/login');
  await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
});

test('browser install prompt is only invoked by a click (event emulation)', async ({ page }) => {
  await page.goto('/patient/login');
  await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, {
      prompt: async () => { document.documentElement.dataset.promptCalls = '1'; },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    });
    window.dispatchEvent(event);
  });
  expect(await page.locator('html').getAttribute('data-prompt-calls')).toBeNull();
  await page.getByRole('button', { name: 'Thêm Smart Hospital vào màn hình chính' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-prompt-calls', '1');
  await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
});

test('English is the default patient language, including install and offline fallbacks', async ({ page, context }) => {
  await context.clearCookies();
  await page.goto('/patient/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible();
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
    window.dispatchEvent(event);
  });
  await expect(page.getByRole('button', { name: 'Add Smart Hospital to the home screen' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await expect(page.getByRole('heading', { name: 'Network connection required' })).toBeVisible();
  await page.reload();
  // The cached static fallback cannot read cookies, so it presents both languages.
  await expect(page.getByRole('heading', { name: 'Network connection required' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cần kết nối mạng' })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole('link', { name: 'Try to reconnect' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome' })).toBeVisible();
});
