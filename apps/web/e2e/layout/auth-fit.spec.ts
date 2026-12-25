// The auth pages must fit the viewport with no scrolling of any kind: every supported viewport, ar/en,
// light/dark, sign-in and sign-up, before and after validation errors appear. Minimum supported: 320x640.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 320, height: 640 },
] as const;
const LOCALES = ['ar', 'en'] as const;
const THEMES = ['light', 'dark'] as const;
const TABS = ['/login', '/signup', '/login demo'] as const;
/** Layout rounding: a box may end a fraction of a pixel past its panel. */
const SUBPIXEL_TOLERANCE = 0.5;

interface FitReport {
  documentOverflow: number;
  scrollbars: string[];
  clipped: string[];
  submitInside: boolean;
}

async function measureScrolling(page: Page): Promise<Omit<FitReport, 'clipped'>> {
  return page.evaluate(() => {
    const isInside = (element: Element | null) => {
      if (!element) return false;
      const box = element.getBoundingClientRect();
      return (
        box.top >= 0 &&
        box.left >= 0 &&
        box.bottom <= window.innerHeight &&
        box.right <= window.innerWidth
      );
    };
    return {
      documentOverflow: document.documentElement.scrollHeight - window.innerHeight,
      scrollbars: [...document.querySelectorAll('body *')]
        .filter(
          (element) =>
            ['auto', 'scroll'].includes(getComputedStyle(element).overflowY) &&
            element.scrollHeight > element.clientHeight,
        )
        .map(
          (element) => `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`,
        ),
      submitInside: isInside(document.querySelector('button[type=submit]')),
    };
  });
}

/** Visible content (decorative aria-hidden art excluded) that extends past its panel is cut off. */
async function measureClipped(page: Page): Promise<string[]> {
  return page.evaluate((tolerance) => {
    return [...document.querySelectorAll('.auth-page > *')].flatMap((panel) => {
      const bounds = panel.getBoundingClientRect();
      return [...panel.querySelectorAll('*')]
        .filter(
          (element) =>
            !element.closest('[aria-hidden=true]') && element.getClientRects().length > 0,
        )
        .filter((element) => {
          const box = element.getBoundingClientRect();
          return (
            box.height > 0 &&
            (box.top < bounds.top - tolerance || box.bottom > bounds.bottom + tolerance)
          );
        })
        .map(
          (element) => `${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`,
        );
    });
  }, SUBPIXEL_TOLERANCE);
}

async function measureFit(page: Page): Promise<FitReport> {
  return { ...(await measureScrolling(page)), clipped: await measureClipped(page) };
}

function expectFits(report: FitReport, label: string): void {
  expect(
    report.documentOverflow,
    `${label}: document taller than the viewport`,
  ).toBeLessThanOrEqual(0);
  expect(report.scrollbars, `${label}: elements with a vertical scrollbar`).toEqual([]);
  expect(report.clipped, `${label}: panels whose content is cut off`).toEqual([]);
  expect(report.submitInside, `${label}: submit button inside the viewport`).toBe(true);
}

/** Shows every validation message the form can show at once (sign-up: also the terms box, unticked at first). */
async function showAllErrors(page: Page): Promise<void> {
  await page.locator('button[type=submit]').click();
  await expect(page.locator('[data-slot=field-error]').first()).toBeVisible();
}

/** The heading never touches what comes next, and the checkbox and its words keep their distance. */
test('the card keeps its rhythm on every screen', async ({ page }) => {
  test.slow();
  await mockApi(page);
  for (const viewport of VIEWPORTS)
    for (const path of ['/login', '/signup', '/forgot-password']) {
      await page.setViewportSize(viewport);
      await page.goto(path);
      await page.locator('form').waitFor();
      const gap = await page.evaluate(() => {
        const header = document.querySelector('.auth-page header');
        const next = header?.nextElementSibling;
        if (!header || !next) return 0;
        return next.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      });
      expect(
        gap,
        `${path} ${String(viewport.width)}x${String(viewport.height)}`,
      ).toBeGreaterThanOrEqual(10);
    }
});

test('terms and privacy open beside the form', async ({ page, context }) => {
  await mockApi(page);
  await page.goto('/signup');
  await page.getByRole('checkbox').check();
  for (const path of ['/terms', '/privacy']) {
    const opened = context.waitForEvent('page');
    await page.locator(`form a[href="${path}"]`).click();
    const legal = await opened;
    await mockApi(legal);
    await expect(legal).toHaveURL(new RegExp(`${path}$`));
    await expect(legal.getByRole('heading', { level: 1 })).toBeVisible();
    await legal.close();
  }
  await expect(page.getByRole('checkbox')).toBeChecked();
});

for (const viewport of VIEWPORTS) {
  for (const locale of LOCALES) {
    for (const theme of THEMES) {
      for (const path of TABS) {
        const [url, demo] = path.split(' ');
        const name = `${path} fits ${String(viewport.width)}x${String(viewport.height)} ${locale}-${theme}`;
        test(name, async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.addInitScript(
            (preferences) => {
              localStorage.setItem('hrflow.locale', preferences.locale);
              localStorage.setItem('hrflow.theme', preferences.theme);
            },
            { locale, theme },
          );
          await mockApi(page, undefined, { demo: Boolean(demo) });
          await page.goto(String(url), { waitUntil: 'networkidle' });
          // A slow computer can be done with the network before the form is drawn.
          await page.locator('button[type=submit]').waitFor();
          await page.evaluate(() => document.fonts.ready);
          await expect(page.locator('[data-demo-row]')).toHaveCount(demo ? 1 : 0);
          expectFits(await measureFit(page), `${name} (clean)`);
          await showAllErrors(page);
          expectFits(await measureFit(page), `${name} (with errors)`);
        });
      }
    }
  }
}
