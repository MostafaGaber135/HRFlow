// Parts of the signed-in shell that differ from the prototype on purpose, against our own approved pictures: the
// counts on the collapsed rail, the expanded sidebar, the phone bar and the bell, in ar/en and light/dark.
import { test, type Page } from '@playwright/test';
import { expectBaseline } from './baseline';
import { mockApi } from './screen-fixtures';
import { prepareApp, REAL_LETTER_WIDTHS, settle } from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const REASON = 'Count badges: smaller, on the icon corner with a ring (asked for in phase 9).';
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const PARTS = [
  { name: 'rail-count', size: DESKTOP, collapsed: true, target: '[data-slot=sidebar]' },
  {
    name: 'sidebar-count',
    size: DESKTOP,
    collapsed: false,
    target: '[data-slot=sidebar]',
  },
  {
    name: 'phone-bar-count',
    size: PHONE,
    collapsed: false,
    target: 'nav:has(a[href="/approvals"]):visible',
  },
  { name: 'bell-count', size: DESKTOP, collapsed: false, target: 'header' },
] as const;

async function openPart(
  page: Page,
  locale: 'ar' | 'en',
  theme: 'light' | 'dark',
  collapsed: boolean,
) {
  await prepareApp(page, { locale, theme, reference: 'prototype' });
  await page.addInitScript((value) => {
    localStorage.setItem('hrflow.sidebar-collapsed', String(value));
  }, collapsed);
  await mockApi(page, 'manager', { locale });
  await page.goto('/team', { waitUntil: 'networkidle' });
  await settle(page);
}

for (const part of PARTS)
  for (const locale of ['ar', 'en'] as const)
    for (const theme of ['light', 'dark'] as const) {
      const key = `${part.name}.${locale}-${theme}`;
      test(key, async ({ page }) => {
        await page.setViewportSize(part.size);
        await openPart(page, locale, theme, part.collapsed);
        const box = await page
          .locator(part.target)
          .first()
          .evaluate((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return { x, y, width, height: Math.min(height, 330) };
          });
        expectBaseline(key, await page.screenshot({ animations: 'disabled', clip: box }), REASON);
      });
    }
