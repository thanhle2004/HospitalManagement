import { defineConfig, devices } from '@playwright/test';

// Opt-in verification configuration for slower local research workstations.
export default defineConfig({
  testDir: './e2e', fullyParallel: false, workers: 1, retries: 0, reporter: 'line', timeout: 120_000,
  expect: { timeout: 30_000 },
  use: { baseURL: 'http://localhost:3001', trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev -- --webpack', url: 'http://localhost:3001/login', reuseExistingServer: true, timeout: 300_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
