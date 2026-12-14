// Playwright: visual regression (e2e/visual) and, from Phase 8, end-to-end flows (e2e/flows).
// Starts the Vite dev server itself, which also serves the design references under /__design/.
import { defineConfig, devices } from '@playwright/test';

const DEV_SERVER_URL = 'http://localhost:5173';
const COMPONENT_VIEWPORT = { width: 1280, height: 800 };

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
  ],
  webServer: {
    command: 'pnpm dev',
    url: DEV_SERVER_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
