// Screens added after the design, with no reference picture: for the accessibility and responsive checks.
import type { Page } from '@playwright/test';
import { INVITE_TOKEN } from './account-fixtures';
import { DRAFT_RUN_ID, PAYSLIP_ID } from './payroll-fixtures';
import type { ScreenCase } from './screen-cases';

export const PASSWORD_PAGES: readonly ScreenCase[] = [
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
export const LATER_PAGES: readonly ScreenCase[] = [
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
