// The code screens against our own approved pictures (the design has none): sign-up, forgotten password, invite,
// on a desktop and on the smallest phone, and the code boxes of the design-system page.
import { test } from '@playwright/test';
import { ACCOUNT_STEPS, openAccountStep } from './account-steps';
import { expectBaseline } from './baseline';
import { mockApi } from './screen-fixtures';
import { prepareApp, REAL_LETTER_WIDTHS, settle } from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const SIZES = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 320, height: 640 },
] as const;
const REASON = 'The design has no screens for codes by e-mail.';

for (const locale of ['ar', 'en'] as const)
  for (const theme of ['light', 'dark'] as const) {
    for (const size of SIZES)
      for (const step of ACCOUNT_STEPS) {
        const key = `account-${step}-${size.name}.${locale}-${theme}`;
        test(key, async ({ page }) => {
          await page.setViewportSize(size);
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await prepareApp(page, { locale, theme, reference: 'prototype' });
          await mockApi(page);
          await openAccountStep(page, step);
          await settle(page);
          expectBaseline(key, await page.screenshot({ caret: 'hide' }), REASON);
        });
      }
    const key = `otp-input.${locale}-${theme}`;
    test(key, async ({ page }) => {
      await prepareApp(page, { locale, theme, reference: 'prototype' });
      await mockApi(page);
      await page.goto('/design-system');
      await settle(page);
      const picture = await page.getByTestId('otp-demo').screenshot({ caret: 'hide' });
      expectBaseline(key, picture, REASON);
    });
  }
