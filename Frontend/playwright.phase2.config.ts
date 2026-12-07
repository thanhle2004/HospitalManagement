import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e-phase2', outputDir: '../artifacts/phase2-interfaces/browser', workers: 1, retries: 0, reporter: 'list',
  use: { baseURL: 'http://localhost:3102', trace: 'retain-on-failure' },
  webServer: { command: 'node node_modules/next/dist/bin/next start -p 3102', url: 'http://localhost:3102/scanner', reuseExistingServer: false, timeout: 60_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PWA_BROWSER_CHANNEL } }],
});
