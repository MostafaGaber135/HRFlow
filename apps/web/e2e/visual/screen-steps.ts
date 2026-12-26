// Shared steps for screen comparisons: opening a prototype screen in a given language and theme, settling
// fonts and the pointer, and pinning the demo morning (device clock and location) before the app loads.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { AT_DESK, DEMO_NOW } from './attendance-fixtures';
import type { Region } from './compare';

export interface Mode {
  locale: 'ar' | 'en';
  theme: 'light' | 'dark';
  reference: 'png' | 'prototype';
}

/**
 * For comparisons with a picture made on another computer. Without a screen, Chromium on Linux rounds every letter to
 * whole pixels, so lines are longer or shorter there than on Windows and in the design, and words wrap elsewhere.
 * With this, text is as wide as its font says on every system.
 */
export const REAL_LETTER_WIDTHS = { launchOptions: { args: ['--font-render-hinting=none'] } };

// The prototype's controls for its own demo, which the app leaves out on purpose.
/** "View as" and the phone preview. */
const DEMO_IN_TOP_BAR = '.role-sw, .topbar [data-r=mobile]';
/** The quick sign-in under the card. */
const DEMO_SIGN_IN = '.demo';
/** The review switches of two tables, and the "outside the zone" switch. */
const DEMO_IN_CARDS =
  '.card-h .row:has([data-act=tstate]), .card-h .seg:has([data-act=estate]), .simrow';
/** What is left closes the gap, as in the app; only a card keeps its height. */
const WITHOUT_DEMO = `${DEMO_IN_TOP_BAR}, ${DEMO_SIGN_IN} {display: none !important}
  ${DEMO_IN_CARDS} {visibility: hidden !important}`;
/** What the prototype opens over a page. */
const OPEN_ON_TOP = '.drawer, .modal, .notifp';

const LOCATION_ACCURACY_METERS = 12;
const PNG_DIRECTORY = new URL('../../../../docs/design/screens/png/', import.meta.url);

/** AR-light and EN-dark compare with the reference PNGs; AR-dark and EN-light with the prototype in that mode. */
export const MODES: readonly Mode[] = [
  { locale: 'ar', theme: 'light', reference: 'png' },
  { locale: 'en', theme: 'dark', reference: 'png' },
  { locale: 'ar', theme: 'dark', reference: 'prototype' },
  { locale: 'en', theme: 'light', reference: 'prototype' },
];

export function referencePng(screen: string, mode: Mode): Buffer {
  const suffix = `${mode.locale.toUpperCase()}-${mode.theme}`;
  return readFileSync(new URL(`${screen}-${suffix}.png`, PNG_DIRECTORY));
}

export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#boot-splash').waitFor({ state: 'detached' });
  await page.mouse.move(0, 0);
}

async function loadPrototype(page: Page, screen: string, mode: Mode): Promise<void> {
  // Its clock starts at 08:52:10 and runs on: a slow computer would photograph a later second.
  await page.clock.setFixedTime(DEMO_NOW);
  await page.goto(`/__design/screens/html/${screen}.html`, { waitUntil: 'networkidle' });
  // A DOM click, not a pointer click: on drawer screens the prototype's scrim covers the top bar.
  const press = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        (element as HTMLElement).click();
      });
  if (mode.locale === 'en') await press('[data-act=lang][data-v=en]');
  if (mode.theme === 'dark') await press('[data-act=theme]');
}

/** Opens the prototype's screen HTML switched to `mode`, without its demo controls; the caller screenshots it. */
export async function openPrototype(page: Page, screen: string, mode: Mode): Promise<void> {
  await loadPrototype(page, screen, mode);
  await page.addStyleTag({ content: WITHOUT_DEMO });
  await settle(page);
}

async function regionsOf(page: Page, selector: string): Promise<Region[]> {
  const parts = await page.locator(selector).all();
  const boxes = await Promise.all(parts.map((part) => part.boundingBox()));
  return boxes.filter((box) => box !== null);
}

/** One region from the first to the last of them. */
function around(regions: Region[]): Region[] {
  if (regions.length === 0) return [];
  const x = Math.min(...regions.map((region) => region.x));
  const y = Math.min(...regions.map((region) => region.y));
  const right = Math.max(...regions.map((region) => region.x + region.width));
  const bottom = Math.max(...regions.map((region) => region.y + region.height));
  return [{ x, y, width: right - x, height: bottom - y }];
}

function overlap(one: Region, two: Region): boolean {
  return (
    one.x < two.x + two.width &&
    two.x < one.x + one.width &&
    one.y < two.y + two.height &&
    two.y < one.y + one.height
  );
}

/**
 * Where a reference PNG shows the demo controls, measured on the prototype in the same language and theme. In the top bar
 * this includes the language switch and the theme button, which stand between them and so have another place there than
 * in the app; the other two modes and the bell-count pictures check those. A control under an open drawer, dialog or
 * panel is not masked, so nothing of what lies over it goes unchecked.
 */
export async function demoControlRegions(
  page: Page,
  screen: string,
  mode: Mode,
): Promise<Region[]> {
  await loadPrototype(page, screen, mode);
  await settle(page);
  const onTop = await regionsOf(page, OPEN_ON_TOP);
  const controls = [
    ...around(await regionsOf(page, DEMO_IN_TOP_BAR)),
    ...(await regionsOf(page, `${DEMO_SIGN_IN}, ${DEMO_IN_CARDS}`)),
  ];
  return controls.filter((control) => !onTop.some((region) => overlap(control, region)));
}

/** Language and theme from `mode`, the device clock at 08:52:10 and the device 42 m from the office. */
export async function prepareApp(page: Page, mode: Mode): Promise<void> {
  await page.addInitScript(
    ({ locale, theme }) => {
      localStorage.setItem('hrflow.locale', locale);
      localStorage.setItem('hrflow.theme', theme);
    },
    { locale: mode.locale, theme: mode.theme },
  );
  await page.clock.setFixedTime(DEMO_NOW);
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ ...AT_DESK, accuracy: LOCATION_ACCURACY_METERS });
}
