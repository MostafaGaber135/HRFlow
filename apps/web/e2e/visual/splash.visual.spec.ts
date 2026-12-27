// The splash screen against our own approved pictures (the design has none): desktop and the smallest phone.
import { test } from '@playwright/test';
import { expectBaseline } from './baseline';
import { prepareApp, REAL_LETTER_WIDTHS } from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const SIZES = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 320, height: 640 },
] as const;

for (const size of SIZES)
  for (const locale of ['ar', 'en'] as const)
    for (const theme of ['light', 'dark'] as const) {
      const key = `splash-${size.name}.${locale}-${theme}`;
      test(key, async ({ page }) => {
        await page.setViewportSize(size);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await prepareApp(page, { locale, theme, reference: 'prototype' });
        await page.route(/\/src\/main\.tsx|\/@vite\/|\/@react-refresh/, () => undefined);
        await page.goto('/login', { waitUntil: 'commit' });
        await page.locator('.splash-mark').waitFor();
        expectBaseline(key, await page.screenshot(), 'The design has no splash screen.');
      });
    }
