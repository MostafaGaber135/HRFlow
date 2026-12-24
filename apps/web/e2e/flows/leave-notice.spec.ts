// Notice periods: the text follows the company's settings in both languages, a late request is warned about and can
// still be sent, and the approver sees "Late notice".
import { expect, test, type Page } from '@playwright/test';
import { AHMED_FORM_OPTIONS, saraApprovals } from '../visual/leave-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { pickDate } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { ...EN_LIGHT, locale: 'ar' } as const;

async function withNotice(page: Page, annualDaysBefore: number) {
  const { policy } = AHMED_FORM_OPTIONS;
  const notice = { ...policy.notice, annualDaysBefore };
  await page.route(
    (url) => url.pathname === '/api/leave/requests/form-options',
    (route) => route.fulfill({ json: { ...AHMED_FORM_OPTIONS, policy: { ...policy, notice } } }),
  );
}

test('the form shows the period of the chosen type, from the company settings', async ({
  page,
}) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await withNotice(page, 10);
  await page.goto('/leave/new');
  await expect(page.getByText(/at least 10 days before the leave starts/)).toBeVisible();
});

test('the same in Arabic, with its plural', async ({ page }) => {
  await prepareApp(page, AR_LIGHT);
  await mockApi(page, 'employee');
  await withNotice(page, 7);
  await page.goto('/leave/new');
  await expect(page.getByText(/قبل بداية الإجازة بـ ?7 أيام/)).toBeVisible();
});

test('a date that is too close warns, and the request can still be sent', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  let sent = false;
  await page.route(
    (url) => url.pathname === '/api/leave/requests',
    (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      sent = true;
      return route.fulfill({ status: 422, json: { error: 'x', code: 'INTERNAL' } });
    },
  );
  await page.goto('/leave/new');
  const warning = page.getByText('This request is late:');
  await pickDate(page, 'From', [28, 12, 2026]);
  await expect(warning).toHaveCount(0);
  await pickDate(page, 'From', [16, 12, 2026]);
  await expect(warning).toBeVisible();
  await page.getByRole('textbox', { name: 'Reason' }).fill('Family matter');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect.poll(() => sent).toBe(true);
});

test("My balances lists the periods as the company's own rule", async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/balances');
  await expect(page.getByText(/at least 7 days before the leave starts/i)).toBeVisible();
  await expect(page.getByText(/Your company sets these periods/)).toBeVisible();
});

test('the approver sees "Late notice" on the late request only', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'manager');
  const approvals = saraApprovals('en');
  await page.route(
    (url) => url.pathname === '/api/leave/approvals',
    (route) =>
      route.fulfill({
        json: {
          ...approvals,
          items: approvals.items.map((item, index) => ({ ...item, lateNotice: index === 1 })),
        },
      }),
  );
  await page.goto('/approvals');
  await expect(page.getByText('Late notice')).toHaveCount(1);
});
