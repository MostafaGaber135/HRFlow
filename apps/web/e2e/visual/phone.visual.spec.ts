// Screen 22 is a demo page: the employee Home inside a phone frame, with notes beside it. Only the phone's
// screen is compared: it is cropped from the reference and the app is rendered at exactly that size.
import { expect, test, type Page } from '@playwright/test';
import { budgetFor } from './budgets';
import { comparePngs, cropPng, maskRegions, type Region } from './compare';
import { recordResult, saveImages } from './report';
import { mockApi } from './screen-fixtures';
import {
  MODES,
  openPrototype,
  prepareApp,
  REAL_LETTER_WIDTHS,
  referencePng,
  settle,
  type Mode,
} from './screen-steps';

test.use(REAL_LETTER_WIDTHS);

const SCREEN = '22-MobileHome';
const DEVICE_SCALE = 2;
/** The frame's rounded inner corners (44px outer radius less the 10px border) show the frame, not the app. */
const CORNER = 34;

async function phoneRegion(page: Page, mode: Mode): Promise<{ region: Region; prototype: Buffer }> {
  await openPrototype(page, SCREEN, mode);
  // The "Simulate: outside the office zone" row is a demo control the app leaves out; hiding it here checks
  // everything else against the prototype. The PNG references still show it (see their budgets).
  await page.addStyleTag({ content: '.simrow{display:none !important}' });
  await settle(page);
  const box = await page.locator('#phoneHost').boundingBox();
  if (!box) throw new Error('The prototype has no #phoneHost.');
  return {
    region: box,
    prototype: await page.screenshot({ animations: 'disabled', caret: 'hide' }),
  };
}

function cornerMasks({ width, height }: Region): Region[] {
  return [
    { x: 0, y: 0, width: CORNER, height: CORNER },
    { x: width - CORNER, y: 0, width: CORNER, height: CORNER },
    { x: 0, y: height - CORNER, width: CORNER, height: CORNER },
    { x: width - CORNER, y: height - CORNER, width: CORNER, height: CORNER },
  ];
}

async function appPhoneShot(page: Page, mode: Mode, region: Region): Promise<Buffer> {
  await page.setViewportSize({
    width: Math.round(region.width),
    height: Math.round(region.height),
  });
  await prepareApp(page, mode);
  await mockApi(page, 'employee');
  await page.goto('/home', { waitUntil: 'networkidle' });
  await page.getByText(/42 (m|م)/).waitFor();
  await settle(page);
  return page.screenshot({ animations: 'disabled', caret: 'hide' });
}

for (const mode of MODES) {
  const key = `${SCREEN}.${mode.locale}-${mode.theme}`;
  test(`${SCREEN} (${mode.locale}-${mode.theme}) phone screen matches the ${mode.reference} reference`, async ({
    page,
  }) => {
    const { region, prototype } = await phoneRegion(page, mode);
    const source = mode.reference === 'png' ? referencePng(SCREEN, mode) : prototype;
    const masks = cornerMasks(region);
    const expected = maskRegions(cropPng(source, region, DEVICE_SCALE), masks, DEVICE_SCALE);
    const actual = maskRegions(await appPhoneShot(page, mode, region), masks, DEVICE_SCALE);
    const comparison = comparePngs(expected, actual);
    const budget = budgetFor(key);
    saveImages(key, { expected, actual, diff: comparison.diffPng });
    recordResult({
      key,
      reference:
        mode.reference === 'png'
          ? `screens/png/${SCREEN}-${mode.locale.toUpperCase()}-${mode.theme}.png (phone screen)`
          : `screens/html/${SCREEN}.html (${mode.locale}, ${mode.theme}, phone screen)`,
      diffPercent: comparison.diffPercent,
      budgetPercent: budget.maxPercent,
      sizeMatches: comparison.sizeMatches,
      size: `${String(comparison.width)}x${String(comparison.height)}`,
      note: `Phone screen only, frame corners masked. ${budget.reason}`,
    });
    expect(
      comparison.diffPercent,
      `${key}: ${comparison.diffPercent.toFixed(2)}%`,
    ).toBeLessThanOrEqual(budget.maxPercent);
  });
}
