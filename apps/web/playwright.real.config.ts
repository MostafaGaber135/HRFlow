// End-to-end tests with nothing mocked: the production web build behind its security headers, the real API with its
// own database and Redis index (apps/api/tools/e2e-server.ts), and real mail caught by Mailpit.
// Needs `pnpm db:up`; run with `pnpm test:e2e`. E2E_BASE_URL tests a server that is already running instead, such as
// the Docker images; it must send its mail to the same Mailpit.
import { defineConfig, devices } from '@playwright/test';

/** Another project may use 3100 on the same computer: E2E_API_PORT=3120 pnpm test:e2e. */
const API_PORT = Number(process.env.E2E_API_PORT ?? '3100');
const WEB_PORT = 5190;
const API_URL = `http://localhost:${String(API_PORT)}`;
const WEB_URL = `http://localhost:${String(WEB_PORT)}`;
const RUNNING_SERVER = process.env.E2E_BASE_URL;
const START_TIMEOUT_MS = 180_000;
/** Sign-up, mail and several pages in one story. */
const TEST_TIMEOUT_MS = 90_000;

export default defineConfig({
  testDir: './e2e/real',
  globalTeardown: './e2e/real/delete-mail.ts',
  timeout: TEST_TIMEOUT_MS,
  // One story at a time: with the API, the web build, Postgres and Mailpit on the same machine, parallel browsers
  // ran an 8 GB machine out of memory and froze every server for seconds; one worker is also faster there.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: RUNNING_SERVER ?? WEB_URL,
    viewport: { width: 1440, height: 900 },
    timezoneId: 'Africa/Cairo',
    trace: 'retain-on-failure',
  },
  webServer: RUNNING_SERVER
    ? undefined
    : [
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
