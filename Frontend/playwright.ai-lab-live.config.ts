import { defineConfig, devices } from '@playwright/test';

// Actual application only: start the real backend and frontend before this suite.
export default defineConfig({
  testDir: './e2e-live', workers: 1, retries: 0, timeout: 300_000,
  expect: { timeout: 60_000 }, reporter: 'line',
  use: { baseURL: process.env.AI_LAB_DEMO_URL || 'http://localhost:3001', trace: 'off', screenshot: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
