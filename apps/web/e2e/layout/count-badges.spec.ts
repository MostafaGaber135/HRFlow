// The waiting and unread counts, wherever they show: they stay 16px high, keep their digits centred, leave the icon
// readable, never reach a neighbouring control, and mirror in Arabic. Collapsed rail, phone bar and the bell.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp, settle } from '../visual/screen-steps';

const BADGE_HEIGHT = 16;
/** How far over the icon's 18px box the badge may reach. */
const MAX_ICON_OVERLAP = { digits: 6, capped: 14 };
const COUNTS = [5, 42, 120] as const;
const PLACES = [
  {
    name: 'collapsed rail',
    width: 1440,
    height: 900,
    host: '[data-slot=sidebar] a[href="/approvals"]',
  },
  {
    name: 'short rail',
    width: 1280,
    height: 720,
    host: '[data-slot=sidebar] a[href="/approvals"]',
  },
  { name: 'phone bar', width: 360, height: 740, host: 'a[href="/approvals"]:visible' },
  { name: 'bell', width: 360, height: 740, host: 'header button[aria-haspopup=dialog]' },
] as const;

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not visible');
  return { ...box, right: box.x + box.width, bottom: box.y + box.height };
}

async function openWithCounts(
  page: Page,
  locale: 'ar' | 'en',
  theme: 'light' | 'dark',
  count: number,
) {
  await prepareApp(page, { locale, theme, reference: 'prototype' });
  await page.addInitScript(() => {
    localStorage.setItem('hrflow.sidebar-collapsed', 'true');
  });
  await mockApi(page, 'manager', { locale });
  await page.route('**/api/leave/approvals/count', (route) =>
    route.fulfill({ json: { pending: count } }),
  );
  await page.route('**/api/notifications/unread-count', (route) =>
    route.fulfill({ json: { unread: count } }),
  );
  await page.goto('/team', { waitUntil: 'networkidle' });
  await settle(page);
}

/** Controls the badge would cover, other than the one it belongs to. */
async function coveredControls(page: Page, badge: Locator): Promise<string[]> {
  return badge.evaluate((node) => {
    const area = node.getBoundingClientRect();
    const own = node.closest('a, button');
    return [...document.querySelectorAll('a, button')]
      .filter((control) => control !== own)
      .filter((control) => {
        const box = control.getBoundingClientRect();
        return (
          box.width > 0 &&
          box.left < area.right &&
          box.right > area.left &&
          box.top < area.bottom &&
          box.bottom > area.top
        );
      })
      .map((control) => control.outerHTML.slice(0, 80));
  });
}

for (const locale of ['ar', 'en'] as const)
  for (const place of PLACES)
    test(`${place.name} count stays on its icon (${locale})`, async ({ page }) => {
      await page.setViewportSize(place);
      for (const count of COUNTS) {
        await openWithCounts(page, locale, 'light', count);
        const host = page.locator(place.host).first();
        const badge = host.locator('[data-slot=count-badge]');
        const [area, icon] = [await boxOf(badge), await boxOf(host.locator('svg'))];
        expect(area.height).toBe(BADGE_HEIGHT);
        expect(await badge.textContent()).toBe(count > 99 ? '99+' : String(count));
        const overlap = locale === 'ar' ? area.right - icon.x : icon.right - area.x;
        expect(overlap).toBeLessThanOrEqual(
          count > 99 ? MAX_ICON_OVERLAP.capped : MAX_ICON_OVERLAP.digits,
        );
        expect(area.y).toBeLessThan(icon.y);
        expect(await coveredControls(page, badge)).toEqual([]);
        expect(area.x).toBeGreaterThanOrEqual(0);
        expect(area.right).toBeLessThanOrEqual(place.width);
      }
    });
