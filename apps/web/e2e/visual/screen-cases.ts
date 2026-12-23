// The design's 21 desktop screens as steps in the app: path, role, data scenario and what to wait for. Used by the
// visual comparison and the accessibility audit.
import type { RoleKey } from '@hrflow/shared';
import type { Page } from '@playwright/test';
import { sampleRequestId } from './leave-fixtures';
import { mockApi, SIGN_IN_SAMPLE, type MockScenario } from './screen-fixtures';
import { prepareApp, settle, type Mode } from './screen-steps';

export interface ScreenCase {
  screen: string;
  path: string;
  role?: RoleKey;
  /** A part that cannot match, e.g. a real map against the prototype's drawing; left out of the comparison. */
  mask?: string;
  fill?: (page: Page) => Promise<void>;
  scenario?: MockScenario;
}

async function fillSignIn(page: Page): Promise<void> {
  await page.locator('input[type=email]').fill(SIGN_IN_SAMPLE.email);
  await page.locator('input[type=password]').fill('x'.repeat(SIGN_IN_SAMPLE.maskedPasswordLength));
}

async function openAddEmployee(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Add and invite employee|إضافة موظف ودعوته)$/ }).click();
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
  // Seven people; counted in the body, because phone cards have no header row.
  await page.locator('tbody').getByRole('row').nth(6).waitFor();
}

async function waitForCalendar(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^14 (Dec|ديسمبر) 2026$/ }).waitFor();
}

async function waitForRows(page: Page): Promise<void> {
  await page
    .getByText(/^(R-1051|medical-report\.pdf)$/)
    .first()
    .waitFor();
}

async function waitForFacts(page: Page): Promise<void> {
  await page.getByText('medical-report.pdf').first().waitFor();
}

async function waitForSkeleton(page: Page): Promise<void> {
  await page.locator('#main [aria-busy=true]').first().waitFor();
}

/** The table retries a failed load before it shows the error panel. */
async function waitForRetryButton(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^(Try again|إعادة المحاولة)$/ }).waitFor();
}

async function acceptTerms(page: Page): Promise<void> {
  await page.getByRole('checkbox').check();
}

async function waitForDashboard(page: Page): Promise<void> {
  await waitForRows(page);
  await page
    .getByText(/^(Present|حاضر)$/)
    .first()
    .waitFor();
}

async function waitForChart(page: Page): Promise<void> {
  await page.locator('.recharts-line-curve').waitFor();
}

async function waitForMap(page: Page): Promise<void> {
  await page.locator('.leaflet-interactive').first().waitFor();
}

async function openNotifications(page: Page): Promise<void> {
  await waitForHome(page);
  await page.getByRole('button', { name: /^(Notifications|الإشعارات)/ }).click();
  await page.getByRole('dialog').waitFor();
}

export const SCREENS: readonly ScreenCase[] = [
  { screen: '01-LoginScreen', path: '/login', fill: fillSignIn },
  // The design shows the terms already accepted; the app leaves that to the person (BUG-A1).
  { screen: '02-SignupScreen', path: '/signup', fill: acceptTerms },
  { screen: '03-EmployeeHome', path: '/home', role: 'employee', fill: waitForHome },
  {
    screen: '04-CheckoutConfirm',
    path: '/home',
    role: 'employee',
    // The design's plain dialog: a check-out on a day off is never early (at 08:52 on a working day it would be).
    scenario: { checkedIn: true, dayOff: 'weekend' },
    fill: openCheckout,
  },
  { screen: '05-LeaveRequest', path: '/leave/new', role: 'employee', fill: waitForCalendar },
  { screen: '06-MyRequests', path: '/requests', role: 'employee', fill: waitForRows },
  { screen: '07-ManagerDashboard', path: '/dashboard', role: 'manager', fill: waitForDashboard },
  { screen: '08-Approvals', path: '/approvals', role: 'manager', fill: waitForRows },
  { screen: '09-TeamAttendance', path: '/team', role: 'manager', fill: waitForTeam },
  {
    screen: '10-TeamAttendanceLoading',
    path: '/team',
    role: 'manager',
    scenario: { team: 'loading' },
    fill: waitForSkeleton,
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
  { screen: '14-Reports', path: '/reports', role: 'admin', fill: waitForChart },
  { screen: '15-AdminDashboard', path: '/dashboard', role: 'admin', fill: waitForDashboard },
  { screen: '16-Employees', path: '/admin/employees', role: 'admin' },
  {
    screen: '17-AddEmployeeDrawer',
    path: '/admin/employees',
    role: 'admin',
    fill: openAddEmployee,
  },
  { screen: '18-RolesPermissions', path: '/admin/roles', role: 'admin' },
  {
    screen: '19-CompanySettings',
    path: '/admin/settings',
    role: 'admin',
    fill: waitForMap,
    mask: '#main [role=region]',
  },
  { screen: '20-Notifications', path: '/home', role: 'employee', fill: openNotifications },
  {
    screen: '21-NotificationsEmpty',
    path: '/home',
    role: 'employee',
    scenario: { notifications: 'empty' },
    fill: openNotifications,
  },
];

/** Opens the screen in the app on the demo morning and waits until its data shows. */
export async function openScreen(page: Page, entry: ScreenCase, mode: Mode): Promise<void> {
  await prepareApp(page, mode);
  await mockApi(page, entry.role, { ...entry.scenario, locale: mode.locale });
  await page.goto(entry.path, {
    waitUntil: entry.scenario?.team === 'loading' ? 'load' : 'networkidle',
  });
  await entry.fill?.(page);
  await settle(page);
}
