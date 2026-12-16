// Shared steps for screen comparisons: opening a prototype screen in a given language and theme, settling
// fonts and the pointer, and pinning the demo morning (device clock and location) before the app loads.
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { AT_DESK, DEMO_NOW } from './attendance-fixtures';

export interface Mode {
  locale: 'ar' | 'en';
  theme: 'light' | 'dark';
  reference: 'png' | 'prototype';
}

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

/** Opens the prototype's screen HTML switched to `mode`; the caller screenshots it (or a part of it). */
export async function openPrototype(page: Page, screen: string, mode: Mode): Promise<void> {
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
  await settle(page);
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
