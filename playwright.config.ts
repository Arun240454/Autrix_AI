import { defineConfig, devices } from '@playwright/test';

// End-to-end test of the demo-script happy path against the production build.
// Run: npm run e2e   (builds first, then serves dist/ on port 4310)
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4310', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: { command: 'node tools/serve-dist.mjs 4310', url: 'http://localhost:4310', reuseExistingServer: true, timeout: 30_000 },
});
