// The public demo with nothing mocked (docs/DEMO.md): the production web build and the real API with DEMO_MODE on, on a
// database of its own (apps/api/tools/e2e-server.ts). Needs `pnpm db:up`; run with `pnpm test:demo`.
import { defineConfig, devices } from '@playwright/test';

const API_PORT = 3110;
const WEB_PORT = 5191;
const API_URL = `http://localhost:${String(API_PORT)}`;
const WEB_URL = `http://localhost:${String(WEB_PORT)}`;
const START_TIMEOUT_MS = 180_000;
/** One story opens every page of a role in both languages, twice. */
const TEST_TIMEOUT_MS = 1_200_000;
/** One click or wait: a sign-in that fails says so at once, not when the whole story's time is up. */
const ACTION_TIMEOUT_MS = 60_000;

export default defineConfig({
  testDir: './e2e/demo',
  timeout: TEST_TIMEOUT_MS,
  outputDir: './test-results/demo',
  // Reading can be done side by side; three browsers beside the servers fit an 8 GB machine.
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB_URL,
    actionTimeout: ACTION_TIMEOUT_MS,
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Africa/Cairo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'wake-up', testMatch: 'wake-up.spec.ts' },
    { name: 'words', testMatch: 'words.spec.ts' },
    // The reset replaces requests others may be looking at, so it comes after them.
    { name: 'switch', testMatch: 'switch.spec.ts', dependencies: ['words'] },
  ],
  webServer: [
    {
      command: 'pnpm --filter @hrflow/api e2e:server',
      url: `${API_URL}/api/health`,
      env: { API_PORT: String(API_PORT), E2E_WEB_URL: WEB_URL, E2E_DEMO: 'true' },
      timeout: START_TIMEOUT_MS,
      reuseExistingServer: Boolean(process.env.E2E_REUSE),
    },
    {
      command: `pnpm exec vite build && pnpm exec vite preview --port ${String(WEB_PORT)} --strictPort`,
      url: WEB_URL,
      // As the live demo is built (docs/FREE-DEMO.md).
      env: { API_PROXY_TARGET: API_URL, VITE_API_SLEEPS: 'true' },
      timeout: START_TIMEOUT_MS,
      reuseExistingServer: Boolean(process.env.E2E_REUSE),
    },
  ],
});
