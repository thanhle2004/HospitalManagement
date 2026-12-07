import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['e2e-pwa/**/*.spec.ts', 'e2e/staff-access.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'line',
  use: { baseURL: 'http://localhost:3101', trace: 'retain-on-failure' },
  webServer: {
    command: 'node node_modules/next/dist/bin/next start -p 3101',
    url: 'http://localhost:3101/patient/login',
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PWA_BROWSER_CHANNEL } }],
});
