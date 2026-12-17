// The sign-in and sign-up pages offer no shortcuts: no buttons that fill in a sample account, in either language.
// The only buttons are the form's own (tabs, language, theme, show password, submit).
import { expect, test } from '@playwright/test';
import { prepareApp } from '../visual/screen-steps';

const SHORTCUT_NAMES = /^(Employee|Manager|Company admin|موظف|مدير|مدير الشركة)$/i;

for (const locale of ['ar', 'en'] as const)
  for (const path of ['/login', '/signup'])
    test(`${path} has no sample-account shortcuts in ${locale}`, async ({ page }) => {
      await prepareApp(page, { locale, theme: 'light', reference: 'prototype' });
      await page.goto(path);
      await expect(page.locator('form')).toBeVisible();
      await expect(page.getByRole('button', { name: SHORTCUT_NAMES })).toHaveCount(0);
      await expect(page.getByText(/quick demo|دخول تجريبي/i)).toHaveCount(0);
      await expect(page.locator('[data-testid=demo-sign-in]')).toHaveCount(0);
      expect(await page.content()).not.toMatch(/(ahmed.mohamed|sara.ali|hoda.fathy)@/);
    });
