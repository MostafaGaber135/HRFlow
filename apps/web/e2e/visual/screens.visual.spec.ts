// Visual regression for whole screens at 1440x900 @2x. AR-light and EN-dark compare with the reference PNGs
// in docs/design/screens/png; AR-dark and EN-light with the prototype screen HTML switched to that mode.
import { readFileSync } from 'node:fs';
import type { RoleKey } from '@hrflow/shared';
import { expect, test, type Page } from '@playwright/test';
import { budgetFor } from './budgets';
import { comparePngs, maskRegions, type Region } from './compare';
import { recordResult, saveImages } from './report';
import { mockApi, SIGN_IN_SAMPLE } from './screen-fixtures';

const DEVICE_SCALE = 2;
const PNG_DIRECTORY = new URL('../../../../docs/design/screens/png/', import.meta.url);

interface ScreenCase {
  screen: string;
  path: string;
  role?: RoleKey;
  /** Shell screens: the page body is a later phase, so only the sidebar, top bar and bottom bar are compared. */
  shellOnly?: boolean;
  fill?: (page: Page) => Promise<void>;
}

interface Mode {
  locale: 'ar' | 'en';
  theme: 'light' | 'dark';
  reference: 'png' | 'prototype';
}

const MODES: readonly Mode[] = [
  { locale: 'ar', theme: 'light', reference: 'png' },
  { locale: 'en', theme: 'dark', reference: 'png' },
  { locale: 'ar', theme: 'dark', reference: 'prototype' },
  { locale: 'en', theme: 'light', reference: 'prototype' },
];

async function fillSignIn(page: Page): Promise<void> {
  await page.locator('input[type=email]').fill(SIGN_IN_SAMPLE.email);
  await page.locator('input[type=password]').fill('x'.repeat(SIGN_IN_SAMPLE.maskedPasswordLength));
}

async function openAddEmployee(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Add employee|إضافة موظف)$/ }).click();
  await page.getByRole('dialog').waitFor();
}

const SCREENS: readonly ScreenCase[] = [
  { screen: '01-LoginScreen', path: '/login', fill: fillSignIn },
  { screen: '02-SignupScreen', path: '/signup' },
  { screen: '03-EmployeeHome', path: '/home', role: 'employee', shellOnly: true },
  { screen: '07-ManagerDashboard', path: '/dashboard', role: 'manager', shellOnly: true },
  { screen: '15-AdminDashboard', path: '/dashboard', role: 'admin', shellOnly: true },
  { screen: '16-Employees', path: '/admin/employees', role: 'admin' },
  {
    screen: '17-AddEmployeeDrawer',
    path: '/admin/employees',
    role: 'admin',
    fill: openAddEmployee,
  },
  { screen: '18-RolesPermissions', path: '/admin/roles', role: 'admin' },
];

async function settle(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
}

async function prototypeScreenshot(page: Page, screen: string, mode: Mode): Promise<Buffer> {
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
  return page.screenshot({ animations: 'disabled', caret: 'hide' });
}

async function appScreenshot(
  page: Page,
  entry: ScreenCase,
  mode: Mode,
): Promise<{ png: Buffer; main?: Region }> {
  await page.addInitScript(
    ({ locale, theme }) => {
      localStorage.setItem('hrflow.locale', locale);
      localStorage.setItem('hrflow.theme', theme);
    },
    { locale: mode.locale, theme: mode.theme },
  );
  await mockApi(page, entry.role);
  await page.goto(entry.path, { waitUntil: 'networkidle' });
  await entry.fill?.(page);
  await settle(page);
  const main = entry.shellOnly
    ? ((await page.locator('#main').boundingBox()) ?? undefined)
    : undefined;
  return { png: await page.screenshot({ animations: 'disabled', caret: 'hide' }), main };
}

function referencePng(screen: string, mode: Mode): Buffer {
  const suffix = `${mode.locale.toUpperCase()}-${mode.theme}`;
  return readFileSync(new URL(`${screen}-${suffix}.png`, PNG_DIRECTORY));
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
      const actual = await appScreenshot(page, entry, mode);
      const masks = actual.main ? [actual.main] : [];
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
        note: entry.shellOnly ? `Shell only (page body masked). ${budget.reason}` : budget.reason,
      });
      expect(
        comparison.diffPercent,
        `${key}: ${comparison.diffPercent.toFixed(2)}%`,
      ).toBeLessThanOrEqual(budget.maxPercent);
    });
  }
}
