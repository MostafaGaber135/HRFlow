// Playwright: visual regression (e2e/visual), layout guarantees (e2e/layout) and, from Phase 8, flows (e2e/flows).
// Starts the Vite dev server itself, which also serves the design references under /__design/.
import { defineConfig, devices } from '@playwright/test';

const DEV_SERVER_URL = `http://localhost:${process.env.DEV_SERVER_PORT ?? '5173'}`;
const COMPONENT_VIEWPORT = { width: 1280, height: 800 };
/** docs/design/screens/png are 2880x1800: a 1440x900 viewport at device scale 2. */
const SCREEN_VIEWPORT = { width: 1440, height: 900 };
const SCREEN_DEVICE_SCALE = 2;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    baseURL: DEV_SERVER_URL,
    colorScheme: 'light',
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
  },
  projects: [
    {
      name: 'components',
      testMatch: 'visual/components.visual.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: COMPONENT_VIEWPORT, deviceScaleFactor: 1 },
    },
    {
      name: 'elements',
      testMatch: [
        'visual/elements.visual.spec.ts',
        'visual/shell-parts.visual.spec.ts',
        'visual/scrollbars.visual.spec.ts',
        'visual/splash.visual.spec.ts',
        'visual/account.visual.spec.ts',
        'visual/profile.visual.spec.ts',
      ],
      use: {
        ...devices['Desktop Chrome'],
        viewport: SCREEN_VIEWPORT,
        deviceScaleFactor: SCREEN_DEVICE_SCALE,
      },
    },
    {
      name: 'a11y',
      testMatch: 'a11y/*.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: SCREEN_VIEWPORT },
    },
    {
      name: 'flows',
      testMatch: 'flows/*.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      // The engine of iPhone's Safari with an iPhone's screen, for what Safari does differently.
      name: 'iphone',
      testMatch: 'flows/pdf-viewer.spec.ts',
      use: { ...devices['iPhone 15'] },
    },
    {
      name: 'layout',
      testMatch: 'layout/*.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'screens',
      testMatch: ['visual/screens.visual.spec.ts', 'visual/phone.visual.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: SCREEN_VIEWPORT,
        deviceScaleFactor: SCREEN_DEVICE_SCALE,
      },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: DEV_SERVER_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
