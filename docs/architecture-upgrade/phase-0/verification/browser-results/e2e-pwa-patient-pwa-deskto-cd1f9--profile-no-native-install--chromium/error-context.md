# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e-pwa\patient-pwa.spec.ts >> desktop installability in a fresh non-incognito profile (no native install)
- Location: e2e-pwa\patient-pwa.spec.ts:96:5

# Error details

```
Error: browserType.launchPersistentContext: Executable doesn't exist at C:\Users\Admin\AppData\Local\ms-playwright\chromium_headless_shell-1243\chrome-headless-shell-win64\chrome-headless-shell.exe
╔════════════════════════════════════════════════════════════╗
║ Looks like Playwright was just installed or updated.       ║
║ Please run the following command to download new browsers: ║
║                                                            ║
║     npx playwright install                                 ║
║                                                            ║
║ <3 Playwright Team                                         ║
╚════════════════════════════════════════════════════════════╝
```

# Test source

```ts
  1   | import { chromium, expect, test } from '@playwright/test';
  2   | 
  3   | test('session bootstrap, refresh, QR rendering and logout retain existing behavior (mock APIs)', async ({ page, context }) => {
  4   |   let loggedIn = true;
  5   |   let logoutCalls = 0;
  6   |   const profile = {
  7   |     id: 'pwa-test', fullName: 'Patient PWA Test', phone: '0900000000',
  8   |     gender: null, birthday: null, email: null, address: null, identityNumber: null, emergencyContact: null,
  9   |     patientType: { id: 1, code: 'STANDARD', name: 'Bệnh nhân thường' }, createdAt: '2026-01-01T00:00:00Z',
  10  |   };
  11  |   await context.addCookies([{ name: 'hm_patient_access', value: 'mock-only', url: 'http://localhost:3101' }]);
  12  |   await context.route('**/api/patient/session', async (route) => {
  13  |     if (route.request().method() === 'DELETE') {
  14  |       loggedIn = false;
  15  |       logoutCalls++;
  16  |       return route.fulfill({ status: 204 });
  17  |     }
  18  |     return route.fulfill({ status: loggedIn ? 200 : 401, json: loggedIn
  19  |       ? { success: true, statusCode: 200, data: profile }
  20  |       : { success: false, statusCode: 401, message: 'Chưa đăng nhập' } });
  21  |   });
  22  |   await context.route('**/api/patient/backend/**', async (route) => {
  23  |     const data = route.request().url().endsWith('/visits/me/pwa-visit') ? {
  24  |       id: 'pwa-visit', status: 'WAITING', patientId: profile.id,
  25  |       flow: { id: 1, code: 'GENERAL_CHECKUP', name: 'Khám tổng quát' },
  26  |       createdAt: '2026-01-01T00:00:00Z', startedAt: null, completedAt: null, cancelledAt: null,
  27  |       steps: [{ id: 1, code: 'INTERNAL', status: 'ASSIGNED', isOptional: false, isAdHoc: false, displayOrder: 1,
  28  |         roomType: { id: 1, name: 'Nội tổng quát' }, dependsOn: [], completedAt: null,
  29  |         assignment: { room: { id: 1, roomNumber: 'QA101', name: 'Phòng QA' }, qrToken: 'pwa-test-qr-not-a-real-token', qrExpiresAt: null } }],
  30  |     } : [];
  31  |     return route.fulfill({ json: { success: true, statusCode: 200, data } });
  32  |   });
  33  |   await page.setViewportSize({ width: 390, height: 844 });
  34  |   await page.goto('/patient/login');
  35  |   await expect(page).toHaveURL(/\/patient$/);
  36  |   await expect(page.getByRole('heading', { name: 'Hôm nay bạn cần gì?' })).toBeVisible();
  37  |   await page.reload();
  38  |   await expect(page.getByRole('heading', { name: 'Hôm nay bạn cần gì?' })).toBeVisible();
  39  |   await page.goto('/patient/visits/pwa-visit');
  40  |   await expect(page.getByAltText('Mã QR check-in phòng khám')).toBeVisible();
  41  |   await expect(page.getByText('Phòng QA101 · Phòng QA').first()).toBeVisible();
  42  |   const cacheUrls = await page.evaluate(async () => {
  43  |     await navigator.serviceWorker.ready;
  44  |     return (await (await caches.open('smart-hospital-patient-static-v1')).keys()).map((request) => request.url);
  45  |   });
  46  |   expect(cacheUrls.every((url) => new URL(url).pathname.startsWith('/patient-pwa/v1/'))).toBe(true);
  47  |   await page.getByRole('link', { name: 'Cá nhân', exact: true }).click();
  48  |   await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  49  |   await page.getByRole('dialog').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  50  |   await expect(page).toHaveURL(/\/patient\/login$/);
  51  |   await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  52  |   expect(logoutCalls).toBe(1);
  53  |   await context.clearCookies();
  54  |   await page.goto('/patient/profile');
  55  |   await expect(page).toHaveURL(/\/patient\/login$/);
  56  | });
  57  | 
  58  | test('patient manifest, icons, metadata and scoped worker; staff unaffected', async ({ page, request }, testInfo) => {
  59  |   await page.goto('/patient/login');
  60  |   await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  61  |   await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/patient/manifest.webmanifest');
  62  |   await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  63  |   await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Smart Hospital');
  64  |   const manifestResponse = await request.get('/patient/manifest.webmanifest');
  65  |   expect(manifestResponse.ok()).toBeTruthy();
  66  |   const manifest = await manifestResponse.json();
  67  |   expect(manifest).toMatchObject({ name: 'Smart Hospital', start_url: '/patient/login', scope: '/patient', display: 'standalone', orientation: 'portrait' });
  68  |   for (const icon of [...manifest.icons, { src: '/patient-pwa/v1/apple-touch-icon.png', sizes: '180x180' }]) {
  69  |     const response = await request.get(icon.src);
  70  |     expect(response.status()).toBe(200);
  71  |     const png = await response.body();
  72  |     const [width, height] = icon.sizes.split('x').map(Number);
  73  |     expect(png.readUInt32BE(16)).toBe(width);
  74  |     expect(png.readUInt32BE(20)).toBe(height);
  75  |   }
  76  |   await page.evaluate(() => navigator.serviceWorker.ready);
  77  |   await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toContain('/patient-sw.js');
  78  |   const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  79  |   expect(scope).toBe('http://localhost:3101/patient');
  80  |   const devtools = await page.context().newCDPSession(page);
  81  |   const browserManifest = await devtools.send('Page.getAppManifest');
  82  |   expect(browserManifest.errors).toEqual([]);
  83  |   const eligibility = await devtools.send('Page.getInstallabilityErrors');
  84  |   await testInfo.attach('desktop-chromium-installability', { body: JSON.stringify(eligibility, null, 2), contentType: 'application/json' });
  85  |   // Playwright's isolated contexts are incognito, where native install is
  86  |   // intentionally unavailable. Fail on every other installability error.
  87  |   expect(eligibility.installabilityErrors.filter((error) => error.errorId !== 'in-incognito')).toEqual([]);
  88  |   await devtools.detach();
  89  |   await page.goto('/login');
  90  |   await expect(page.getByRole('heading', { name: 'Đăng nhập hệ thống' })).toBeVisible();
  91  |   await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  92  |   await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
  93  |   expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
  94  | });
  95  | 
  96  | test('desktop installability in a fresh non-incognito profile (no native install)', async ({}, testInfo) => {
> 97  |   const context = await chromium.launchPersistentContext(testInfo.outputPath('installability-profile'), {
      |                   ^ Error: browserType.launchPersistentContext: Executable doesn't exist at C:\Users\Admin\AppData\Local\ms-playwright\chromium_headless_shell-1243\chrome-headless-shell-win64\chrome-headless-shell.exe
  98  |     channel: process.env.PWA_BROWSER_CHANNEL,
  99  |     headless: true,
  100 |   });
  101 |   try {
  102 |     const page = await context.newPage();
  103 |     await page.goto('http://localhost:3101/patient/login');
  104 |     await page.evaluate(() => navigator.serviceWorker.ready);
  105 |     const devtools = await context.newCDPSession(page);
  106 |     const result = await devtools.send('Page.getInstallabilityErrors');
  107 |     await testInfo.attach('normal-profile-installability', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  108 |     expect(result.installabilityErrors).toEqual([]);
  109 |     await devtools.detach();
  110 |   } finally {
  111 |     await context.close();
  112 |   }
  113 | });
  114 | 
  115 | test('offline navigation shows only generic fallback and safe cache entries', async ({ page, context }) => {
  116 |   await page.goto('/patient/login');
  117 |   await page.evaluate(() => navigator.serviceWorker.ready);
  118 |   await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  119 |   await context.setOffline(true);
  120 |   await expect(page.getByRole('heading', { name: 'Cần kết nối mạng' })).toBeVisible();
  121 |   await page.reload();
  122 |   await expect(page.getByRole('heading', { name: 'Cần kết nối mạng' })).toBeVisible();
  123 |   const urls = await page.evaluate(async () => {
  124 |     const cache = await caches.open('smart-hospital-patient-static-v1');
  125 |     return (await cache.keys()).map((request) => new URL(request.url).pathname);
  126 |   });
  127 |   expect(urls).toHaveLength(5);
  128 |   expect(urls.every((url) => url.startsWith('/patient-pwa/v1/'))).toBe(true);
  129 |   await context.setOffline(false);
  130 |   await page.getByRole('link', { name: 'Thử kết nối lại' }).click();
  131 |   await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  132 | });
  133 | 
  134 | test('iOS guidance is dismissible and stays dismissed on reload (emulation)', async ({ page }, testInfo) => {
  135 |   await page.setViewportSize({ width: 390, height: 844 });
  136 |   await page.addInitScript(() => {
  137 |     Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1' });
  138 |   });
  139 |   await page.goto('/patient/login');
  140 |   await page.getByRole('button', { name: 'Thêm Smart Hospital vào màn hình chính' }).click();
  141 |   await expect(page.getByRole('dialog')).toContainText('Chia sẻ');
  142 |   await page.screenshot({ path: testInfo.outputPath('ios-install-guidance.png') });
  143 |   await page.getByRole('button', { name: 'Đã hiểu' }).click();
  144 |   await page.reload();
  145 |   await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
  146 | });
  147 | 
  148 | test('standalone mode hides install guidance (emulation)', async ({ page }) => {
  149 |   await page.addInitScript(() => {
  150 |     Object.defineProperty(navigator, 'standalone', { value: true });
  151 |     Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Safari' });
  152 |   });
  153 |   await page.goto('/patient/login');
  154 |   await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  155 |   await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
  156 | });
  157 | 
  158 | test('browser install prompt is only invoked by a click (event emulation)', async ({ page }) => {
  159 |   await page.goto('/patient/login');
  160 |   await expect(page.getByRole('heading', { name: 'Chào mừng bạn' })).toBeVisible();
  161 |   await page.evaluate(() => {
  162 |     const event = new Event('beforeinstallprompt', { cancelable: true });
  163 |     Object.assign(event, {
  164 |       prompt: async () => { document.documentElement.dataset.promptCalls = '1'; },
  165 |       userChoice: Promise.resolve({ outcome: 'accepted' }),
  166 |     });
  167 |     window.dispatchEvent(event);
  168 |   });
  169 |   expect(await page.locator('html').getAttribute('data-prompt-calls')).toBeNull();
  170 |   await page.getByRole('button', { name: 'Thêm Smart Hospital vào màn hình chính' }).click();
  171 |   await expect(page.locator('html')).toHaveAttribute('data-prompt-calls', '1');
  172 |   await expect(page.getByRole('complementary', { name: 'Cài đặt Smart Hospital' })).toHaveCount(0);
  173 | });
  174 | 
```