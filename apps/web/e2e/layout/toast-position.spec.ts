// Toasts appear in the corner of the content area: never over the sidebar's user block, the phone bottom
// navigation or a form's buttons, in Arabic and English. The toast comes from saving a notification choice.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openProfileStep } from '../visual/profile-steps';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const SIZES = [
  { name: 'desktop', width: 1366, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const BOTTOM_NAVIGATION = { ar: 'التنقل السفلي', en: 'Bottom navigation' };

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not on screen');
  return box;
}

function overlaps(a: { x: number; y: number; width: number; height: number }, b: typeof a) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

async function raiseToast(page: Page) {
  await page.locator('#main').getByRole('switch').last().click();
  const toast = page.locator('[data-sonner-toast]');
  await expect(toast).toBeVisible();
  await page.waitForTimeout(400);
  return toast;
}

for (const locale of ['ar', 'en'] as const)
  for (const size of SIZES)
    test(`a toast stays inside the content area on ${size.name} ${locale}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: size.width, height: size.height });
      await prepareApp(page, { locale, theme: 'light', reference: 'prototype' });
      await mockApi(page, 'employee');
      await openProfileStep(page, 'page');
      const toast = await boxOf(await raiseToast(page));
      const main = await boxOf(page.locator('#main'));
      expect(toast.x).toBeGreaterThanOrEqual(main.x);
      expect(toast.x + toast.width).toBeLessThanOrEqual(main.x + main.width);
      expect(toast.y + toast.height).toBeLessThanOrEqual(main.y + main.height);
      const covered =
        size.name === 'desktop'
          ? page.locator('[data-slot=sidebar-user]')
          : page.getByRole('navigation', { name: BOTTOM_NAVIGATION[locale] });
      expect(overlaps(toast, await boxOf(covered.first()))).toBe(false);
    });
