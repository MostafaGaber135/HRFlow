// Reports against a mocked API: the filters reach the server, the same figures show as a chart or as tables, and
// an export downloads the server's file for the filters on screen. Employees cannot open the page.
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_DEPARTMENTS, type PermissionKey } from '@hrflow/shared';
import { departmentId } from '../visual/employee-fixtures';
import { sampleLeaveBalanceReport } from '../visual/holiday-fixtures';
import { sampleReport } from '../visual/report-fixtures';
import { mockApi, sessionFor } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { listField, pick } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const SALES = DEFAULT_DEPARTMENTS.sales?.en ?? '';
const EXPORT_PATH = '/api/reports/attendance/export';

async function openReports(page: Page): Promise<void> {
  await mockApi(page, 'admin');
  await prepareApp(page, EN_LIGHT);
  await page.goto('/reports');
  await page.getByRole('group', { name: 'Attendance rate trend' }).waitFor();
}

test('the filters are sent to the server', async ({ page }) => {
  await openReports(page);
  const asked = page.waitForRequest((request) => request.url().includes('range=7'));
  await pick(page, listField(page, 'Date range'), /7 days/);
  await asked;
  const filtered = page.waitForRequest((request) =>
    request.url().includes(`departmentId=${departmentId('sales')}`),
  );
  await pick(page, listField(page, 'Department'), SALES);
  expect(new URL((await filtered).url()).searchParams.get('range')).toBe('7');
});

test('the table view shows the figures of the chart', async ({ page }) => {
  await openReports(page);
  await page.getByRole('radio', { name: 'Table' }).click();
  await expect(page.getByRole('group', { name: 'Attendance rate trend' })).toBeHidden();
  await expect(page.getByRole('cell', { name: '94.6%' }).first()).toBeVisible();
  await expect(page.getByRole('row', { name: /Operations\s*9/ })).toBeVisible();
});

test('9d-B6 the department summary lists every department with its figures', async ({ page }) => {
  await openReports(page);
  const table = page
    .getByRole('table')
    .filter({ has: page.getByRole('columnheader', { name: 'Leave days' }) });
  await expect(page.getByText('Department summary')).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText([
    'Department',
    'Employees',
    'Attendance rate',
    'Late arrivals',
    'Leave days',
  ]);
  await expect(table.getByRole('row')).toHaveCount(Object.keys(DEFAULT_DEPARTMENTS).length + 1);
});

test('BUG-D3 work on days off is named under the figures', async ({ page }) => {
  await mockApi(page, 'admin');
  await page.route('**/api/reports/attendance?*', (route) =>
    route.fulfill({ json: { ...sampleReport(30), daysOffWorked: 3 } }),
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/reports');
  await page.getByRole('group', { name: 'Attendance rate trend' }).waitFor();
  await expect(page.getByText(/^3 check-ins on weekends or holidays/)).toBeVisible();
});

test('an export downloads the file for the filters on screen', async ({ page }) => {
  await openReports(page);
  await page.route(
    (url) => url.pathname === EXPORT_PATH,
    (route) => route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7' }),
  );
  const asked = page.waitForRequest((request) => request.url().includes(EXPORT_PATH));
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF' }).click();
  const query = new URL((await asked).url()).searchParams;
  expect(Object.fromEntries(query)).toMatchObject({ range: '30', format: 'pdf', locale: 'en' });
  expect((await downloaded).suggestedFilename()).toBe(
    'attendance-report-2026-11-15-2026-12-14.pdf',
  );
  await expect(page.getByText('File ready')).toBeVisible();
});

test('a failed export says so and downloads nothing', async ({ page }) => {
  await openReports(page);
  await page.getByRole('button', { name: 'Excel', exact: true }).click();
  await expect(page.getByText('File ready')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Excel', exact: true })).toBeEnabled();
});

test('an employee is kept out of reports', async ({ page }) => {
  await mockApi(page, 'employee');
  await prepareApp(page, EN_LIGHT);
  await page.goto('/reports');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
});

/** Reports as an employee whose role was given these extra permissions. */
async function openAsEmployeeWith(page: Page, extra: PermissionKey[]): Promise<string[]> {
  await mockApi(page, 'employee');
  await page.route('**/api/auth/refresh', async (route) => {
    const session = sessionFor('employee');
    session.user.permissions.push(...extra);
    await route.fulfill({ json: session });
  });
  await page.route('**/api/reports/attendance?*', (route) =>
    route.fulfill({ json: sampleReport(30) }),
  );
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await prepareApp(page, EN_LIGHT);
  await page.goto('/reports');
  await page.getByRole('group', { name: 'Attendance rate trend' }).waitFor();
  return asked;
}

test('BUG-F4 an employee with "View reports" sees only what the API serves, and no error card', async ({
  page,
}) => {
  const asked = await openAsEmployeeWith(page, ['rp.view']);
  await expect(page.getByText(/Leave balances/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /PDF|Excel/ })).toHaveCount(0);
  await expect(page.getByText("Couldn't load the report")).toHaveCount(0);
  expect(asked).not.toContain('/api/reports/leave-balances');
});

test('BUG-F4 the leave balances appear with a leave permission', async ({ page }) => {
  const asked = await openAsEmployeeWith(page, ['rp.view', 'lv.team']);
  await page.getByRole('tab', { name: 'Leave balances' }).click();
  await expect(page.getByRole('heading', { name: /Leave balances/ })).toBeVisible();
  expect(asked).toContain('/api/reports/leave-balances');
});

test('BUG-E5 a viewer nobody reports to reads why the report is empty', async ({ page }) => {
  await mockApi(page, 'manager');
  await page.route('**/api/reports/attendance?*', (route) =>
    route.fulfill({
      json: { ...sampleReport(30), scope: 'team', people: 0, attendanceRate: null, trend: [] },
    }),
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/reports');
  await expect(page.getByText('Nobody reports to you')).toBeVisible();
  await expect(page.getByText(/show only the people who report directly to you/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'PDF' })).toHaveCount(0);
});

test('an empty leave balances report says which choice left it empty', async ({ page }) => {
  await mockApi(page, 'admin');
  await prepareApp(page, EN_LIGHT);
  await page.route('**/api/reports/leave-balances*', async (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const narrowed = asked.get('toSettleOnly') === 'true' || asked.has('departmentId');
    const report = sampleLeaveBalanceReport('company');
    await route.fulfill({ json: narrowed ? { ...report, rows: [] } : report });
  });
  await page.goto('/reports');
  await page.getByRole('tab', { name: 'Leave balances' }).click();
  await page.getByRole('switch').click();
  await expect(page.getByText('No days to settle')).toBeVisible();
  await expect(page.getByText('Nobody here has unused days older than 3 years')).toBeVisible();
  await page.getByRole('switch').click();
  await pick(page, listField(page, 'Department'), SALES);
  await expect(page.getByText('No employees in this department')).toBeVisible();
});
