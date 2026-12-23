// What the leave screens explain under Law 14/2025 (pending legal review): the six-months rule instead of a silent
// zero, the live balance preview with casual leave taken from annual leave, and the same figures for the approver.
import { expect, test, type Page } from '@playwright/test';
import type { LeaveFormOptions } from '@hrflow/shared';
import { AHMED_FORM_OPTIONS, requestDetail, sampleRequestId } from '../visual/leave-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { ...EN_LIGHT, locale: 'ar' } as const;

const day = (page: Page, date: string) => page.getByRole('button', { name: date, exact: true });

/** The form's options as the server sends them, with `change` applied (e.g. a recent hire date). */
async function changeFormOptions(page: Page, change: Partial<LeaveFormOptions>) {
  await page.route(
    (url) => url.pathname === '/api/leave/requests/form-options',
    (route) => route.fulfill({ json: { ...AHMED_FORM_OPTIONS, ...change } }),
  );
}

test('a new hire is told when annual leave starts instead of seeing a silent zero', async ({
  page,
}) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await changeFormOptions(page, { joinedOn: '2026-10-01' });
  await page.goto('/leave/new');
  await expect(page.getByText('Annual leave starts after 6 months of service')).toBeVisible();
  await expect(page.getByText(/From 1 Apr 2027 \(Law 14\/2025, Art\. 124\)/)).toBeVisible();
});

test('the six-months notice in Arabic', async ({ page }) => {
  await prepareApp(page, AR_LIGHT);
  await mockApi(page, 'employee');
  await changeFormOptions(page, { joinedOn: '2026-10-01' });
  await page.goto('/leave/new');
  await expect(page.getByText(/124/).first()).toBeVisible();
  await expect(page.locator('body')).not.toContainText('متوافق');
});

test('the preview shows the annual balance change and the casual deduction', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await page.getByRole('button', { name: /^Casual leave/ }).click();
  await day(page, '20 Dec 2026').click();
  await day(page, '20 Dec 2026').click();
  await expect(page.getByLabel(/^Annual leave: 11 to 10$/)).toBeVisible();
  await expect(page.getByLabel(/^Casual leave this year: 3 to 4$/)).toBeVisible();
  await expect(
    page.getByText(/taken from your annual balance \(Law 14\/2025, Art\. 128\)/),
  ).toBeVisible();
});

test('the approver sees what the request does to the balance', async ({ page }) => {
  const id = sampleRequestId('R-1052');
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'manager');
  await page.route(
    (url) => url.pathname === `/api/leave/requests/${id}`,
    (route) => {
      const detail = requestDetail(id, 'manager', 'en');
      const casual = { usedBefore: 3, usedAfter: 5, maxDaysPerYear: 7 };
      const balanceImpact = [{ year: 2026, before: 11, after: 9, casual }];
      return route.fulfill({ json: { ...detail, balanceImpact } });
    },
  );
  await page.goto(`/approvals/${id}`);
  await expect(page.getByText('If approved')).toBeVisible();
  await expect(page.getByLabel(/^Annual leave: 11 to 9$/)).toBeVisible();
  await expect(page.getByLabel(/^Casual leave this year: 3 to 5$/)).toBeVisible();
});
