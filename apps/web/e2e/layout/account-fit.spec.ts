// The code screens never scroll and keep every control on screen, down to 320x640, in both languages and themes.
import { expect, test } from '@playwright/test';
import { ACCOUNT_STEPS, openAccountStep } from '../visual/account-steps';
import { mockApi } from '../visual/screen-fixtures';

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 320, height: 640 },
] as const;
const MIN_BOX_WIDTH = 32;

for (const locale of ['ar', 'en'] as const)
  for (const theme of ['light', 'dark'] as const)
    for (const step of ACCOUNT_STEPS)
      test(`${step} fits every size ${locale}-${theme}`, async ({ page }) => {
        await page.addInitScript(
          (choice) => {
            localStorage.setItem('hrflow.locale', choice.locale);
            localStorage.setItem('hrflow.theme', choice.theme);
          },
          { locale, theme },
        );
        await mockApi(page);
        await openAccountStep(page, step);
        for (const viewport of VIEWPORTS) {
          await page.setViewportSize(viewport);
          const report = await page.evaluate(() => {
            const controls = [...document.querySelectorAll('main button, main input, main a')];
            return {
              overflow: [
                document.documentElement.scrollHeight - window.innerHeight,
                document.documentElement.scrollWidth - window.innerWidth,
              ],
              outside: controls
                .map((control) => control.getBoundingClientRect())
                .filter((box) => box.top < 0 || box.left < 0)
                .concat(
                  controls
                    .map((control) => control.getBoundingClientRect())
                    .filter((box) => box.bottom > innerHeight || box.right > innerWidth),
                ).length,
              boxes: [...document.querySelectorAll('[data-slot=otp-input] input')].map(
                (box) => box.getBoundingClientRect().width,
              ),
            };
          });
          const label = `${String(viewport.width)}x${String(viewport.height)}`;
          expect(Math.max(...report.overflow), label).toBeLessThanOrEqual(0);
          expect(report.outside, label).toBe(0);
          for (const width of report.boxes) expect(width, label).toBeGreaterThan(MIN_BOX_WIDTH);
        }
      });
