// Accessibility audit of every screen in both languages and themes, plus phone width: axe-core's WCAG 2.2 A and AA
// rules and its best practices (landmarks, headings). Any finding fails the test and is named in it.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openScreen, SCREENS, type ScreenCase } from '../visual/screen-cases';
import { openProfileStep, PROFILE_STEPS } from '../visual/profile-steps';
import { mockApi } from '../visual/screen-fixtures';
import { DRAFT_RUN_ID, PAYSLIP_ID } from '../visual/payroll-fixtures';
import { INVITE_TOKEN } from '../visual/account-fixtures';
import { MODES, prepareApp, settle } from '../visual/screen-steps';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const PHONE = { width: 390, height: 844 };
/** The map's tiles and attribution are drawn by Leaflet. */
const THIRD_PARTY = '.leaflet-container';

const PASSWORD_PAGES: readonly ScreenCase[] = [
  { screen: 'ForgotPassword', path: '/forgot-password' },
  { screen: 'AcceptInvite', path: `/accept-invite#${INVITE_TOKEN}` },
  { screen: 'NotFound', path: '/no-such-page' },
];

const openTab = (index: number) => async (page: Page) => {
  await page.getByRole('tab').nth(index).click();
};

/** The first person's drawer, on the tab at `index`. */
const openPerson = (index: number) => async (page: Page) => {
  await openTab(index)(page);
  await page.locator('tbody button').first().click();
  await page.getByRole('dialog').locator('form').first().waitFor();
};
const OWNER = { role: 'admin', scenario: { payroll: true } } as const;
const RUN_PATH = `/admin/payroll/${DRAFT_RUN_ID}`;

/** Screens added after the design, with no reference picture to compare against. */
const LATER_PAGES: readonly ScreenCase[] = [
  { screen: 'MyBalances', path: '/leave/balances', role: 'employee' },
  { screen: 'ActivityLog', path: '/admin/audit', role: 'admin' },
  { screen: 'ManagerReports', path: '/reports', role: 'manager' },
  { screen: 'ReportsBalances', path: '/reports', role: 'admin', fill: openTab(1) },
  { screen: 'ReportsHolidays', path: '/reports', role: 'admin', fill: openTab(2) },
  { screen: 'MyMonth', path: '/my-month', role: 'employee' },
  { screen: 'MyMonthFinal', path: '/my-month?month=2026-11', role: 'employee' },
  { screen: 'Payslip', path: `/payslips/${PAYSLIP_ID}`, role: 'employee' },
  { screen: 'Payroll', path: '/admin/payroll', ...OWNER },
  { screen: 'PayrollPeople', path: '/admin/payroll', ...OWNER, fill: openTab(1) },
  { screen: 'PayrollPerson', path: '/admin/payroll', ...OWNER, fill: openPerson(1) },
  { screen: 'PayrollSettings', path: '/admin/payroll', ...OWNER, fill: openTab(2) },
  { screen: 'PayrollRun', path: RUN_PATH, ...OWNER },
  { screen: 'PayrollRunDays', path: RUN_PATH, ...OWNER, fill: openTab(1) },
  { screen: 'PayrollRunPerson', path: RUN_PATH, ...OWNER, fill: openPerson(0) },
];

/** The account button is named after the person; the initials drawn on it are a picture, not a text label. */
function isInitials(rule: string, html: string): boolean {
  return rule === 'label-content-name-mismatch' && html.includes('aria-haspopup="menu"');
}

async function findings(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(RULES)
    .exclude(THIRD_PARTY)
    .analyze();
  return violations.flatMap(({ id, nodes }) =>
    nodes
      .filter((node) => !isInitials(id, node.html))
      .map((node) => `${id}: ${node.target.join(' ')} (${node.any[0]?.message ?? node.html})`),
  );
}

for (const entry of [...SCREENS, ...PASSWORD_PAGES, ...LATER_PAGES])
  for (const mode of MODES)
    test(`${entry.screen} (${mode.locale}-${mode.theme})`, async ({ page }) => {
      await openScreen(page, entry, mode);
      expect(await findings(page)).toEqual([]);
    });

/** The public demo: its sign-in row, its banner and the form without a reason. */
const DEMO_PAGES = [
  { path: '/login', role: undefined, ready: '[data-demo-row]' },
  { path: '/leave/new', role: 'employee', ready: 'aside + main' },
  { path: '/approvals', role: 'manager', ready: 'main tbody a' },
] as const;

for (const { path, role, ready } of DEMO_PAGES)
  for (const mode of MODES)
    test(`Demo ${path} (${mode.locale}-${mode.theme})`, async ({ page }) => {
      await prepareApp(page, mode);
      await mockApi(page, role, { demo: true });
      await page.goto(path);
      await page.locator(ready).first().waitFor();
      await settle(page);
      expect(await findings(page)).toEqual([]);
    });

for (const step of PROFILE_STEPS)
  for (const mode of MODES)
    test(`Profile ${step} (${mode.locale}-${mode.theme})`, async ({ page }) => {
      await prepareApp(page, mode);
      await mockApi(page, 'employee', { picture: true });
      await openProfileStep(page, step);
      await settle(page);
      expect(await findings(page)).toEqual([]);
    });

test.describe('phone', () => {
  test.use({ viewport: PHONE });
  const phoneScreens = SCREENS.filter(({ fill }) => fill?.name !== 'openNotifications');
  for (const entry of [...phoneScreens, ...LATER_PAGES])
    test(entry.screen, async ({ page }) => {
      await openScreen(page, entry, { locale: 'ar', theme: 'light', reference: 'png' });
      expect(await findings(page)).toEqual([]);
    });
});
