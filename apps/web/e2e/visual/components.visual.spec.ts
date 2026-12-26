// Visual regression for the design-system components: each docs/design/components/<Name>/preview.html
// (with tokens.css + bundle.css, as the design host renders it) against its React replica, light and dark.
import { expect, test, type Page } from '@playwright/test';
import {
  PREVIEW_CATALOG,
  type PreviewSlug,
} from '../../src/features/design-system/preview-catalog';
import { budgetFor } from './budgets';
import { comparePngs } from './compare';
import { recordResult, saveImages } from './report';

const THEMES = ['light', 'dark'] as const;
const SPLASH_TIMEOUT_MS = 20_000;

/** What the product owner asked to change after the design was drawn, made in the design's preview as well, so that
 *  everything else is still held to the strict limit. */
const ASKED_FOR_LATER: Partial<Record<PreviewSlug, string>> = {
  // More space between the brand, the section label and the menu.
  sidebar:
    '.sidebar > :first-child{padding-bottom:16px !important}.nav-label{padding:16px 12px 6px !important}',
};

async function settledScreenshot(page: Page, url: string, style = ''): Promise<Buffer> {
  await page.goto(url, { waitUntil: 'networkidle' });
  // A slow computer can be done with the network while the loading screen is still up.
  await expect(page.locator('.splash-screen')).toHaveCount(0, { timeout: SPLASH_TIMEOUT_MS });
  if (style) await page.addStyleTag({ content: style });
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
}

for (const entry of PREVIEW_CATALOG) {
  for (const theme of THEMES) {
    const key = `${entry.slug}.${theme}`;
    test(`${entry.title} (${theme}) matches the design preview`, async ({ page }) => {
      const expected = await settledScreenshot(
        page,
        `/__design/components/${entry.referenceDirectory}/preview.html?theme=${theme}`,
        ASKED_FOR_LATER[entry.slug],
      );
      const actual = await settledScreenshot(page, `/design-system/${entry.slug}?theme=${theme}`);
      const comparison = comparePngs(expected, actual);
      const budget = budgetFor(key);
      saveImages(key, { expected, actual, diff: comparison.diffPng });
      recordResult({
        key,
        reference: `components/${entry.referenceDirectory}/preview.html`,
        diffPercent: comparison.diffPercent,
        budgetPercent: budget.maxPercent,
        sizeMatches: comparison.sizeMatches,
        size: `${String(comparison.width)}x${String(comparison.height)}`,
        note: budget.reason,
      });
      expect(
        comparison.diffPercent,
        `${key}: ${comparison.diffPercent.toFixed(2)}%`,
      ).toBeLessThanOrEqual(budget.maxPercent);
    });
  }
}
