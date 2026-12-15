// Visual regression for whole screens at 1440x900 @2x. AR-light and EN-dark compare with the reference PNGs
// in docs/design/screens/png; AR-dark and EN-light with the prototype screen HTML switched to that mode.
import type { RoleKey } from '@hrflow/shared';
import { expect, test, type Page } from '@playwright/test';
import { budgetFor } from './budgets';
import { comparePngs, maskRegions, type Region } from './compare';
import { recordResult, saveImages } from './report';
import { MODES, openPrototype, prepareApp, referencePng, settle, type Mode } from './screen-steps';
import { sampleRequestId } from './leave-fixtures';
import { mockApi, SIGN_IN_SAMPLE, type MockScenario } from './screen-fixtures';

const DEVICE_SCALE = 2;

interface ScreenCase {
  screen: string;
  path: string;
  role?: RoleKey;
  /** Shell screens: the page body is a later phase, so only the sidebar, top bar and bottom bar are compared. */
  shellOnly?: boolean;
  fill?: (page: Page) => Promise<void>;
  scenario?: MockScenario;
}

async function fillSignIn(page: Page): Promise<void> {
  await page.locator('input[type=email]').fill(SIGN_IN_SAMPLE.email);
  await page.locator('input[type=password]').fill('x'.repeat(SIGN_IN_SAMPLE.maskedPasswordLength));
}

async function openAddEmployee(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Add employee|إضافة موظف)$/ }).click();
  await page.getByRole('dialog').waitFor();
}

/** Home is ready once the clock ticks and the location badge says inside the zone. */
async function waitForHome(page: Page): Promise<void> {
  await page.getByText(/42 (m|م)/).waitFor();
  await page.getByText(/08:52/).first().waitFor();
}

async function openCheckout(page: Page): Promise<void> {
  await waitForHome(page);
  await page.getByRole('button', { name: /^(Check out|تسجيل انصراف)$/ }).click();
  await page.getByRole('alertdialog').waitFor();
}

async function waitForTeam(page: Page): Promise<void> {
  await page.getByRole('row').nth(7).waitFor();
}

async function waitForCalendar(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^14 (Dec|ديسمبر) 2026$/ }).waitFor();
}

async function waitForRows(page: Page): Promise<void> {
  await page.getByText(/^(R-1051|medical-report\.pdf)$/).waitFor();
}

async function waitForFacts(page: Page): Promise<void> {
  await page.getByText('medical-report.pdf').waitFor();
}

/** The table retries a failed load before it shows the error panel. */
async function waitForRetryButton(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Try again|إعادة المحاولة)$/ }).waitFor();
}

const SCREENS: readonly ScreenCase[] = [
  { screen: '01-LoginScreen', path: '/login', fill: fillSignIn },
  { screen: '02-SignupScreen', path: '/signup' },
  { screen: '03-EmployeeHome', path: '/home', role: 'employee', fill: waitForHome },
  {
    screen: '04-CheckoutConfirm',
    path: '/home',
    role: 'employee',
    scenario: { checkedIn: true },
    fill: openCheckout,
  },
  { screen: '05-LeaveRequest', path: '/leave/new', role: 'employee', fill: waitForCalendar },
  { screen: '06-MyRequests', path: '/requests', role: 'employee', fill: waitForRows },
  { screen: '07-ManagerDashboard', path: '/dashboard', role: 'manager', shellOnly: true },
  { screen: '08-Approvals', path: '/approvals', role: 'manager', fill: waitForRows },
  { screen: '09-TeamAttendance', path: '/team', role: 'manager', fill: waitForTeam },
  {
    screen: '10-TeamAttendanceLoading',
    path: '/team',
    role: 'manager',
    scenario: { team: 'loading' },
  },
  { screen: '11-TeamAttendanceEmpty', path: '/team', role: 'manager', scenario: { team: 'empty' } },
  {
    screen: '12-TeamAttendanceError',
    path: '/team',
    role: 'manager',
    scenario: { team: 'error' },
    fill: waitForRetryButton,
  },
  {
    screen: '13-RequestDetail',
    path: `/approvals/${sampleRequestId('R-1052')}`,
    role: 'manager',
    fill: waitForFacts,
  },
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

async function prototypeScreenshot(page: Page, screen: string, mode: Mode): Promise<Buffer> {
  await openPrototype(page, screen, mode);
  return page.screenshot({ animations: 'disabled', caret: 'hide' });
}

async function appScreenshot(
  page: Page,
  entry: ScreenCase,
  mode: Mode,
): Promise<{ png: Buffer; main?: Region }> {
  await prepareApp(page, mode);
  await mockApi(page, entry.role, { ...entry.scenario, locale: mode.locale });
  await page.goto(entry.path, {
    waitUntil: entry.scenario?.team === 'loading' ? 'load' : 'networkidle',
  });
  await entry.fill?.(page);
  await settle(page);
  const main = entry.shellOnly
    ? ((await page.locator('#main').boundingBox()) ?? undefined)
    : undefined;
  return { png: await page.screenshot({ animations: 'disabled', caret: 'hide' }), main };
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
