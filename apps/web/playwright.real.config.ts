// End-to-end tests with nothing mocked: the production web build behind its security headers, the real API with its
// own database and Redis index (apps/api/tools/e2e-server.ts), and real mail caught by Mailpit.
// Needs `pnpm db:up`; run with `pnpm test:e2e`.
import { defineConfig, devices } from '@playwright/test';

const API_PORT = 3100;
const WEB_PORT = 5174;
const API_URL = `http://localhost:${String(API_PORT)}`;
const WEB_URL = `http://localhost:${String(WEB_PORT)}`;
const START_TIMEOUT_MS = 180_000;
/** Sign-up, mail and several pages in one story. */
const TEST_TIMEOUT_MS = 90_000;

export default defineConfig({
  testDir: './e2e/real',
  timeout: TEST_TIMEOUT_MS,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB_URL,
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Africa/Cairo',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @hrflow/api e2e:server',
      url: `${API_URL}/api/health`,
      env: { API_PORT: String(API_PORT), E2E_WEB_URL: WEB_URL },
      timeout: START_TIMEOUT_MS,
      reuseExistingServer: false,
    },
    {
      command: `pnpm exec vite build && pnpm exec vite preview --port ${String(WEB_PORT)} --strictPort`,
      url: WEB_URL,
      env: { API_PROXY_TARGET: API_URL },
      timeout: START_TIMEOUT_MS,
      reuseExistingServer: false,
    },
  ],
});
