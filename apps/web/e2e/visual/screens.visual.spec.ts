// Visual regression for whole screens at 1440x900 @2x. AR-light and EN-dark compare with the reference PNGs
// in docs/design/screens/png; AR-dark and EN-light with the prototype screen HTML switched to that mode.
import { expect, test, type Page } from '@playwright/test';
import { budgetFor } from './budgets';
import { comparePngs, maskRegions, type Region } from './compare';
import { recordResult, saveImages } from './report';
import { openScreen, SCREENS, type ScreenCase } from './screen-cases';
import {
  demoControlRegions,
  MODES,
  openPrototype,
  REAL_LETTER_WIDTHS,
  referencePng,
  type Mode,
} from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const DEVICE_SCALE = 2;

/**
 * Reviewers' menus list every screen their permissions open (requested after phase 6), so they are longer than the
 * prototype's. The menu is left out here, which keeps the strict limit on everything else; navigation tests cover it.
 */
const hasReviewerMenu = (entry: ScreenCase) => entry.role === 'manager' || entry.role === 'admin';

function maskNote(entry: ScreenCase, mode: Mode): string {
  return [
    hasReviewerMenu(entry) ? 'Sidebar menu masked. ' : '',
    entry.mask ? 'Map masked. ' : '',
    mode.reference === 'png' ? "The prototype's demo controls masked. " : '',
  ].join('');
}

/** The sidebar between the brand at its top and the signed-in person at its bottom. */
async function menuRegion(page: Page): Promise<Region | null> {
  const brand = await page.locator('[data-slot=sidebar] > :first-child').first().boundingBox();
  const spacer = await page.locator('[data-slot=sidebar] > .flex-1').boundingBox();
  if (!brand || !spacer) return null;
  const y = brand.y + brand.height;
  return { x: brand.x, y, width: brand.width, height: spacer.y + spacer.height - y };
}

async function prototypeScreenshot(page: Page, screen: string, mode: Mode): Promise<Buffer> {
  await openPrototype(page, screen, mode);
  return page.screenshot({ animations: 'disabled', caret: 'hide' });
}

async function appScreenshot(
  page: Page,
  entry: ScreenCase,
  mode: Mode,
): Promise<{ png: Buffer; masked: Region[] }> {
  await openScreen(page, entry, mode);
  const masked = [
    entry.mask ? await page.locator(entry.mask).boundingBox() : null,
    hasReviewerMenu(entry) ? await menuRegion(page) : null,
  ].filter((region) => region !== null);
  return { png: await page.screenshot({ animations: 'disabled', caret: 'hide' }), masked };
}

for (const entry of SCREENS) {
  for (const mode of MODES) {
    const key = `${entry.screen}.${mode.locale}-${mode.theme}`;
    test(`${entry.screen} (${mode.locale}-${mode.theme}) matches the ${mode.reference} reference`, async ({
      page,
    }) => {
      const reference =
        mode.reference === 'png'
          ? referencePng(entry.screen, mode)
          : await prototypeScreenshot(page, entry.screen, mode);
      const demoControls =
        mode.reference === 'png' ? await demoControlRegions(page, entry.screen, mode) : [];
      const actual = await appScreenshot(page, entry, mode);
      const masks = [...actual.masked, ...demoControls];
      const expected = maskRegions(reference, masks, DEVICE_SCALE);
      const shot = maskRegions(actual.png, masks, DEVICE_SCALE);
      const comparison = comparePngs(expected, shot);
      const budget = budgetFor(key);
      saveImages(key, { expected, actual: shot, diff: comparison.diffPng });
      recordResult({
        key,
        reference:
          mode.reference === 'png'
            ? `screens/png/${entry.screen}-${mode.locale.toUpperCase()}-${mode.theme}.png`
            : `screens/html/${entry.screen}.html (${mode.locale}, ${mode.theme})`,
        diffPercent: comparison.diffPercent,
        budgetPercent: budget.maxPercent,
        sizeMatches: comparison.sizeMatches,
        size: `${String(comparison.width)}x${String(comparison.height)}`,
        note: `${maskNote(entry, mode)}${budget.reason}`,
      });
      expect(
        comparison.diffPercent,
        `${key}: ${comparison.diffPercent.toFixed(2)}%`,
      ).toBeLessThanOrEqual(budget.maxPercent);
    });
  }
}
