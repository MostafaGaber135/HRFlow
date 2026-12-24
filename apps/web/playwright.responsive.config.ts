// Every page, dialog and menu at every screen size (e2e/responsive), on the production build with a mocked server.
// `pnpm test:responsive` is the full set in three browsers; `pnpm test:responsive:quick` is the small one for CI.
import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5192;
const WEB_URL = `http://localhost:${String(WEB_PORT)}`;
const START_TIMEOUT_MS = 180_000;
const TEST_TIMEOUT_MS = 420_000;
const ACTION_TIMEOUT_MS = 15_000;
const WIDE = { width: 1440, height: 900 };
/** A finger: the browser says "coarse pointer", as phones and tablets do. */
const TOUCH = { hasTouch: true, isMobile: true };
const QUICK = process.env.RESPONSIVE_SET === 'quick';

const browsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: WIDE } },
  { name: 'touch', use: { ...devices['Desktop Chrome'], viewport: WIDE, ...TOUCH } },
  { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: WIDE } },
  { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: WIDE } },
];

export default defineConfig({
  testDir: './e2e/responsive',
  timeout: TEST_TIMEOUT_MS,
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    // A step that finds nothing must fail with its name, not hold the run.
    actionTimeout: ACTION_TIMEOUT_MS,
    baseURL: WEB_URL,
    timezoneId: 'Africa/Cairo',
    deviceScaleFactor: 1,
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: QUICK ? browsers.filter(({ name }) => name === 'touch') : browsers,
  webServer: {
    command: `pnpm exec vite build && pnpm exec vite preview --port ${String(WEB_PORT)} --strictPort`,
    url: WEB_URL,
    timeout: START_TIMEOUT_MS,
    reuseExistingServer: Boolean(process.env.E2E_REUSE),
  },
});
