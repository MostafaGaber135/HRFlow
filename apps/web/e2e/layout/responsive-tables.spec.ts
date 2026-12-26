// Under 640px the data tables are cards: no table, page or card scrolls sideways at 360, 375 or 414px, in
// both languages and themes. The reports table has two short columns and stays a table.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

type Role = Parameters<typeof mockApi>[1];
const SCREENS: { path: string; role: Role; ready: RegExp; cards: boolean }[] = [
  { path: '/team', role: 'manager', ready: /Mahmoud Hassan|محمود حسن/, cards: true },
  { path: '/admin/employees', role: 'admin', ready: /Ahmed Mohamed|أحمد محمد/, cards: true },
  { path: '/approvals', role: 'manager', ready: /Mahmoud Hassan|محمود حسن/, cards: true },
  { path: '/requests', role: 'employee', ready: /R-1051/, cards: true },
  { path: '/reports', role: 'admin', ready: /./, cards: false },
];
const WIDTHS = [360, 375, 414];
const MODES = [
  { locale: 'ar', theme: 'light', reference: 'prototype' },
  { locale: 'en', theme: 'dark', reference: 'prototype' },
] as const;

/** Every element that is wider than its own scrolling box. */
function sidewaysScroll(page: Page) {
  return page.evaluate(() =>
    [document.scrollingElement, ...document.querySelectorAll('main, main *')]
      .filter((element): element is Element => element !== null)
      .filter((element) => {
        const style = getComputedStyle(element);
        const scrolls =
          element === document.scrollingElement || /auto|scroll/.test(style.overflowX);
        return scrolls && element.scrollWidth > element.clientWidth + 1;
      })
      .map(
        (element) =>
          element.tagName + (element.className ? `.${element.className.slice(0, 40)}` : ''),
      ),
  );
}

for (const mode of MODES)
  for (const width of WIDTHS)
    for (const screen of SCREENS)
      test(`${screen.path} at ${String(width)}px (${mode.locale}-${mode.theme})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 });
        await prepareApp(page, mode);
        await mockApi(page, screen.role);
        await page.goto(screen.path);
        await page.getByText(screen.ready).first().waitFor();
        expect(await sidewaysScroll(page)).toEqual([]);
        if (!screen.cards) return;
        const table = page.locator('table[data-cards]').first();
        await expect(table.locator('thead')).toBeHidden();
        const row = table.locator('tbody tr').first();
        expect(await row.evaluate((element) => getComputedStyle(element).display)).toBe('grid');
        // Still a table to screen readers: the card is a row and its fields are cells.
        await expect(table.getByRole('row').first()).toBeVisible();
        expect(await row.getByRole('cell').count()).toBeGreaterThan(2);
      });

/** How many lines the text of each element takes. */
function lineCounts(elements: Element[]): number[] {
  return elements.map((element) => {
    const text = document.createRange();
    text.selectNodeContents(element);
    return new Set([...text.getClientRects()].map((line) => Math.round(line.top))).size;
  });
}

// The box is wider in browsers on Linux than on Windows, and used to take its extra width from the columns beside it.
test('the comment box leaves the leave types on one line', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await prepareApp(page, MODES[1]);
  await mockApi(page, 'manager');
  await page.goto('/approvals');
  const types = page.locator('table[data-cards] tbody td:nth-child(2) > div:first-child');
  await expect(types.filter({ hasText: 'Casual leave' }).first()).toBeVisible();
  const lines = await types.evaluateAll(lineCounts);
  expect(lines).toEqual(lines.map(() => 1));
});

test('wide screens keep the table', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await prepareApp(page, MODES[1]);
  await mockApi(page, 'manager');
  await page.goto('/team');
  await expect(page.locator('table[data-cards] thead')).toBeVisible();
});
