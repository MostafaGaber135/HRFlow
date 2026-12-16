// On phones the page title is shown in full in both languages; the language and Sign out live in the account menu.
import { expect, test } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { APP_ROUTES } from './app-routes';

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
] as const;

for (const locale of ['ar', 'en'] as const)
  test(`every page title fits the phone top bar (${locale})`, async ({ page }) => {
    for (const { path, role } of APP_ROUTES) {
      await page.unrouteAll();
      await mockApi(page, role, { locale });
      await prepareApp(page, { locale, theme: 'light', reference: 'prototype' });
      for (const viewport of PHONES) {
        await page.setViewportSize(viewport);
        await page.goto(path);
        const title = page.locator('[data-slot=page-title]');
        await title.waitFor();
        const cut = await title.evaluate((node) => node.scrollWidth - node.clientWidth);
        expect(cut, `${path} at ${String(viewport.width)}px`).toBeLessThanOrEqual(0);
      }
    }
  });

test('the account menu switches the language', async ({ page }) => {
  await mockApi(page, 'employee');
  await prepareApp(page, { locale: 'en', theme: 'light', reference: 'prototype' });
  await page.setViewportSize(PHONES[0]);
  await page.goto('/home');
  await page.getByRole('button', { name: /^Account/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'العربية' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});
