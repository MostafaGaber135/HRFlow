// Scrollbars in both themes, drawn as a person sees them (Playwright hides them by default): a thin thumb at the end
// edge of the page, no light track in the dark theme, and only one of them.
import { chromium, expect, test } from '@playwright/test';
import { expectBaseline } from './baseline';
import { mockApi } from './screen-fixtures';
import { prepareApp, REAL_LETTER_WIDTHS, settle } from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const SIZE = { width: 900, height: 420 };
const STRIP = { width: 120, height: SIZE.height };
const REASON = 'The design shows no scrollbar; asked for in phase 9.';

for (const locale of ['ar', 'en'] as const)
  for (const theme of ['light', 'dark'] as const) {
    const key = `scrollbar.${locale}-${theme}`;
    test(key, async ({ baseURL }) => {
      const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
      try {
        const context = await browser.newContext({
          baseURL,
          viewport: SIZE,
          timezoneId: 'Africa/Cairo',
        });
        const page = await context.newPage();
        await prepareApp(page, { locale, theme, reference: 'prototype' });
        await mockApi(page, 'admin', { locale });
        await page.goto('/admin/settings', { waitUntil: 'networkidle' });
        await settle(page);
        const main = page.locator('#main');
        const gutter = await main.evaluate(
          (node) => (node as HTMLElement).offsetWidth - node.clientWidth,
        );
        expect(gutter, 'a thin scrollbar').toBe(10);
        const x = locale === 'ar' ? 0 : SIZE.width - STRIP.width;
        expectBaseline(key, await page.screenshot({ clip: { x, y: 0, ...STRIP } }), REASON);
      } finally {
        await browser.close();
      }
    });
  }
