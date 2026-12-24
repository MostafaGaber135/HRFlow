// "My month" and the payslip: days only until payroll is approved, then the amounts; and the way there from Home, the
// account menu and the notification.
import { expect, test } from '@playwright/test';
import { PAYSLIP_ID } from '../visual/payroll-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;

test('the current month is not final and shows days without amounts', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/home');
  await page.getByRole('link', { name: 'My month' }).click();
  await expect(page.getByRole('heading', { name: 'My month' })).toBeVisible();
  await expect(page.getByText('Not final', { exact: true })).toBeVisible();
  await expect(page.getByText('Absent without a leave request')).toBeVisible();
  await expect(page.getByText('Waiting for the company')).toBeVisible();
  await expect(page.getByText('Needs your decision')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('EGP');
});

test('an approved month shows the amounts and opens its payslip', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/my-month');
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByText('Final', { exact: true })).toBeVisible();
  await expect(page.getByText('14,533.33 EGP')).toBeVisible();
  await page.getByRole('link', { name: 'Open payslip' }).click();
  await expect(page).toHaveURL(new RegExp(`/payslips/${PAYSLIP_ID}`));
  await expect(page.getByRole('heading', { name: 'Payslip of November 2026' })).toBeVisible();
  await expect(page.getByText('14,000.00 EGP ÷ 30 × 1')).toBeVisible();
});

test('the payslip downloads as a PDF in the language on screen', async ({ page }) => {
  await prepareApp(page, { ...EN_LIGHT, locale: 'ar' });
  await mockApi(page, 'employee');
  let asked = '';
  await page.route(
    (url) => url.pathname === `/api/payslips/${PAYSLIP_ID}/pdf`,
    (route) => {
      asked = route.request().url();
      return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4' });
    },
  );
  await page.goto(`/payslips/${PAYSLIP_ID}`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF' }).click();
  expect((await download).suggestedFilename()).toMatch(/2026-11.*\.pdf$/);
  expect(asked).toContain('locale=ar');
});

test("somebody else's payslip answers as not there", async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/payslips/00000000-0000-4000-9100-000000000099');
  await expect(page.getByText("Couldn't load payroll")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('main')).not.toContainText('EGP');
});

test('the "payslip is ready" notification opens that month', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.route(
    (url) => url.pathname === '/api/notifications',
    (route) =>
      route.fulfill({
        json: {
          items: [
            {
              id: '00000000-0000-4000-9500-000000000001',
              messageKey: 'payroll.payslipReady',
              params: { month: '2026-11' },
              ...{ actorName: null, request: null, tone: 'info', read: false },
              at: '2026-12-02T10:00:00Z',
            },
          ],
        },
      }),
  );
  await page.goto('/home');
  await page.getByRole('button', { name: /notifications/i }).click();
  await page.getByText(/payslip/i).click();
  await expect(page).toHaveURL(/\/my-month/);
  await expect(page.getByText('November 2026', { exact: true })).toBeVisible();
});
