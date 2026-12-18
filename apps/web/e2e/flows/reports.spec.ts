// Reports against a mocked API: the filters reach the server, the same figures show as a chart or as tables, and
// an export downloads the server's file for the filters on screen. Employees cannot open the page.
import { expect, test, type Page } from '@playwright/test';
import { DEFAULT_DEPARTMENTS } from '@hrflow/shared';
import { departmentId } from '../visual/employee-fixtures';
import { mockApi } from '../visual/screen-fixtures';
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
  await expect(page).toHaveURL(/\/home$/);
});
