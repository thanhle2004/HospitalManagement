import { expect, Page, test } from '@playwright/test';

type Workspace = 'ADMIN' | 'DOCTOR' | null;

function session(workspace: Workspace, roles: string[]) {
  return {
    id: '11111111-1111-4111-8111-111111111111', email: 'staff@test.local', role: roles[0] ?? 'NURSE', status: 'ACTIVE', lastLoginAt: null,
    createdAt: '2026-01-01T00:00:00.000Z', profile: { fullName: 'Test Staff', phone: null, avatarUrl: null, gender: null, birthday: null, address: null, description: null },
    effectiveRoles: roles, effectivePermissions: [], workspace,
  };
}

async function mockBackend(page: Page, current: ReturnType<typeof session> | null) {
  await page.route('**/api/session', async (route) => {
    if (!current) return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, statusCode: 401, message: 'Invalid session' }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: 200, data: current }) });
  });
  await page.route('**/api/backend/**', async (route) => {
    const data = route.request().url().includes('activity-logs') ? { items: [], total: 0, page: 1, limit: 12 } : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, statusCode: 200, data }) });
  });
}

async function browserSession(page: Page) {
  await page.context().addCookies([{ name: 'hm_staff_access', value: 'deterministic-e2e-cookie', url: 'http://localhost:3001' }]);
}

// The language preference is a presentation cookie; English applies when it is absent.
async function preferVietnamese(page: Page) {
  await page.context().addCookies([{ name: 'hm_locale', value: 'vi', url: 'http://localhost:3001' }]);
}

test('ADMIN session lands in the existing Admin workspace', async ({ page }) => {
  await browserSession(page);
  await mockBackend(page, session('ADMIN', ['ADMIN']));
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'System overview' })).toBeVisible();
});

test('DOCTOR session lands in the Doctor workspace', async ({ page }) => {
  await browserSession(page);
  await mockBackend(page, session('DOCTOR', ['DOCTOR']));
  await page.goto('/doctor');
  await expect(page).toHaveURL(/\/doctor$/);
  await expect(page.getByRole('heading', { name: 'Your shift has not started yet' })).toBeVisible();
});

test('role without a completed workspace receives the safe landing', async ({ page }) => {
  await browserSession(page);
  await mockBackend(page, session(null, ['NURSE']));
  await page.goto('/workspace-unavailable');
  await expect(page).toHaveURL(/\/workspace-unavailable$/);
  await expect(page.getByRole('heading', { name: 'No workspace available' })).toBeVisible();
  await expect(page.getByText('Roles: NURSE')).toBeVisible();
});

test('unauthenticated or invalid session cannot render a Staff workspace', async ({ page }) => {
  await mockBackend(page, null);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('heading', { name: 'System sign-in' })).toBeVisible();
});

test('Vietnamese preference renders the same workspaces in Vietnamese', async ({ page }) => {
  await browserSession(page);
  await preferVietnamese(page);
  await mockBackend(page, session('ADMIN', ['ADMIN']));
  await page.goto('/admin');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByRole('heading', { name: 'Tổng quan hệ thống' })).toBeVisible();
});

test('Vietnamese preference applies to the doctor and safe-landing workspaces', async ({ page }) => {
  await browserSession(page);
  await preferVietnamese(page);
  await mockBackend(page, session('DOCTOR', ['DOCTOR']));
  await page.goto('/doctor');
  await expect(page.getByRole('heading', { name: 'Hiện chưa đến ca trực' })).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockBackend(page, session(null, ['NURSE']));
  await page.goto('/workspace-unavailable');
  await expect(page.getByRole('heading', { name: 'Chưa có không gian làm việc' })).toBeVisible();
  await expect(page.getByText('Vai trò: NURSE')).toBeVisible();
});

test('language switcher changes the UI both ways and persists without a URL prefix', async ({ page }) => {
  await mockBackend(page, null);
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'System sign-in' })).toBeVisible();

  await page.getByRole('button', { name: 'Tiếng Việt' }).click();
  await expect(page.getByRole('heading', { name: 'Đăng nhập hệ thống' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page).toHaveURL(/\/login$/);
  const cookies = await page.context().cookies();
  expect(cookies.find((cookie) => cookie.name === 'hm_locale')?.value).toBe('vi');

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Đăng nhập hệ thống' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tiếng Việt' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'System sign-in' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'System sign-in' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('an unsupported locale cookie falls back to English', async ({ page }) => {
  await page.context().addCookies([{ name: 'hm_locale', value: 'fr', url: 'http://localhost:3001' }]);
  await mockBackend(page, null);
  await page.goto('/login');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'System sign-in' })).toBeVisible();
});

async function failLogin(page: Page, status: number, message: string) {
  await page.route('**/api/session', async (route) => {
    if (route.request().method() === 'POST') return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, statusCode: status, message }) });
    return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ success: false, statusCode: 401, message: 'Invalid session' }) });
  });
  await page.goto('/login');
  await page.locator('#email').fill('staff@test.local');
  await page.locator('#password').fill('wrong-password');
  await page.locator('form button[type="submit"]').click();
}

test('English sign-in errors explain the status instead of showing the Vietnamese backend message', async ({ page }) => {
  await failLogin(page, 401, 'Email hoặc mật khẩu không đúng');
  await expect(page.getByText('Incorrect email or password.', { exact: true })).toBeVisible();
  await expect(page.getByText('Email hoặc mật khẩu không đúng')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await failLogin(page, 403, 'Tài khoản đã bị khóa');
  await expect(page.getByText('This account cannot sign in. Please contact an administrator.', { exact: true })).toBeVisible();
  await expect(page.getByText('Tài khoản đã bị khóa')).toHaveCount(0);
});

test('Vietnamese sign-in keeps the backend message unchanged', async ({ page }) => {
  await preferVietnamese(page);
  await failLogin(page, 401, 'Email hoặc mật khẩu không đúng');
  await expect(page.getByText('Email hoặc mật khẩu không đúng', { exact: true })).toBeVisible();
});
