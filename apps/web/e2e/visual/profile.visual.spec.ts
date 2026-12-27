// The profile page against our own approved pictures (the design has none): the whole page and each of its drawers,
// on a desktop and on the smallest phone. The page is photographed in a window high enough to show all of it.
import { test } from '@playwright/test';
import { expectBaseline } from './baseline';
import { openProfileStep, PROFILE_STEPS } from './profile-steps';
import { mockApi } from './screen-fixtures';
import { prepareApp, REAL_LETTER_WIDTHS, settle } from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const SIZES = [
  { name: 'desktop', width: 1440, height: 900, pageHeight: 1720 },
  { name: 'phone', width: 320, height: 640, pageHeight: 2200 },
] as const;
const REASON = 'The design has no profile page.';

for (const locale of ['ar', 'en'] as const)
  for (const theme of ['light', 'dark'] as const)
    for (const { name, width, height, pageHeight } of SIZES)
      for (const step of PROFILE_STEPS) {
        const key = `profile-${step}-${name}.${locale}-${theme}`;
        test(key, async ({ page }) => {
          await page.setViewportSize({ width, height: step === 'page' ? pageHeight : height });
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await prepareApp(page, { locale, theme, reference: 'prototype' });
          await mockApi(page, 'employee', { picture: step === 'page' });
          await openProfileStep(page, step);
          await settle(page);
          expectBaseline(key, await page.screenshot({ caret: 'hide' }), REASON);
        });
      }
