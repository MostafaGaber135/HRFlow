// The signed-in shell has one vertical scrollbar at most: the document never scrolls, only <main> does, and the
// sidebar, top bar and phone bottom bar stay where they are while it scrolls. Every app route, four viewports.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { APP_ROUTES } from './app-routes';

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
] as const;
const PHONE_MAX_WIDTH = 760;

async function measureScroll(page: Page) {
  return page.evaluate(() => {
    const scrollsVertically = (element: Element) =>
      ['auto', 'scroll'].includes(getComputedStyle(element).overflowY) &&
      element.scrollHeight > element.clientHeight;
    return {
      documentHeight: document.scrollingElement?.scrollHeight ?? 0,
      viewportHeight: window.innerHeight,
      scrollers: [...document.querySelectorAll('body *')]
        .filter(scrollsVertically)
        .map((element) => element.id || element.outerHTML.slice(0, 120)),
    };
  });
}

/** Boxes of the fixed parts: sidebar and top bar, or top bar and bottom bar on phones. */
async function fixedBoxes(page: Page, phone: boolean) {
  const edge = phone ? page.locator('nav').last() : page.locator('[data-slot=sidebar]');
  return [await page.locator('header').boundingBox(), await edge.boundingBox()];
}

/** The shell clips what does not fit, so the last sidebar row must really be inside. */
async function expectSignOutInside(page: Page, height: number): Promise<void> {
  const box = await page.locator('[data-slot=sidebar] > button').last().boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
}

for (const viewport of VIEWPORTS)
  for (const { path, role, landsOn = path, payroll } of APP_ROUTES)
    test(`${path} (${role}) scrolls only <main> at ${String(viewport.width)}x${String(viewport.height)}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await prepareApp(page, { locale: 'ar', theme: 'light', reference: 'png' });
      await mockApi(page, role, { locale: 'ar', payroll });
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(page.locator('#main')).toBeVisible();
      await expect(page).toHaveURL((url) => url.pathname === landsOn);

      const report = await measureScroll(page);
      expect(report.documentHeight).toBeLessThanOrEqual(report.viewportHeight);
      expect(report.scrollers.filter((scroller) => scroller !== 'main')).toEqual([]);

      const phone = viewport.width <= PHONE_MAX_WIDTH;
      if (!phone) await expectSignOutInside(page, viewport.height);
      const before = await fixedBoxes(page, phone);
      const last = before[1];
      expect((last?.y ?? 0) + (last?.height ?? 0)).toBe(viewport.height);
      await page.locator('#main').evaluate((main) => {
        main.scrollTop = main.scrollHeight;
      });
      expect(await fixedBoxes(page, phone)).toEqual(before);
    });
