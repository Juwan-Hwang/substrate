import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;
/** Run every browser project locally, or in CI when explicitly requested. */
const allBrowsers = !isCI || !!process.env.E2E_ALL_BROWSERS;
/** Target an already-running deployment or local server instead of the default. */
const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? 'github' : 'html',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(allBrowsers
      ? [
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
          { name: 'mobile', use: { ...devices['iPhone 15'] } },
        ]
      : []),
  ],
  webServer: {
    // E2E targets the Northstar consumer fixture. CI runs the production build
    // (built in a previous step) so security headers and CSP match production.
    command: isCI
      ? 'bun run --cwd examples/northstar start'
      : 'bun run --cwd examples/northstar dev',
    url: baseURL,
    reuseExistingServer: !isCI || !!process.env.E2E_REUSE_SERVER,
    timeout: 120_000,
  },
});
