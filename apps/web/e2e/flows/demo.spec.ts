// The public demo in the browser (docs/DEMO.md): one-click sign-in, the banner with its exit, and nothing on screen that
// takes a visitor's words or files. What the server refuses is tested in apps/api/test/demo.integration.test.ts.
import { expect, test, type Page } from '@playwright/test';
import { pickDate } from './pick';
import { mockApi } from '../visual/screen-fixtures';
import { MODES, prepareApp, type Mode } from '../visual/screen-steps';

const ENGLISH: Mode = { locale: 'en', theme: 'light', reference: 'prototype' };
const BANNER = {
  ar: 'نسخة تجريبية، البيانات غير حقيقية',
  en: "Demo: the data isn't real",
};
const EXIT = { ar: 'خروج', en: 'Exit' };
const OWNER = { ar: 'المالك', en: 'Owner' };

/** Every change the page asks the server for, and anything it complains about in the console. */
function watch(page: Page) {
  const writes: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/') && request.method() !== 'GET')
      writes.push(`${request.method()} ${pathname}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return { writes, errors };
}

for (const mode of MODES)
  test(`one click opens the demo, and Exit leaves it (${mode.locale}-${mode.theme})`, async ({
    page,
  }) => {
    await prepareApp(page, mode);
    await mockApi(page, undefined, { demo: true });
    await page.goto('/login');
    await page.getByRole('button', { name: OWNER[mode.locale], exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText(BANNER[mode.locale])).toBeVisible();
    await page.getByRole('button', { name: EXIT[mode.locale], exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText(BANNER[mode.locale])).toHaveCount(0);
  });

test('without the demo there are no buttons and no banner', async ({ page }) => {
  await prepareApp(page, ENGLISH);
  await mockApi(page);
  const answered = page.waitForResponse((response) => response.url().endsWith('/api/demo'));
  await page.goto('/login');
  await answered;
  await expect(page.locator('form')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Owner', exact: true })).toHaveCount(0);
  expect(await page.content()).not.toMatch(/(ahmed.mohamed|sara.ali|hoda.fathy)@/);
});

test('a leave request asks for the dates only', async ({ page }) => {
  await prepareApp(page, ENGLISH);
  await mockApi(page, 'employee', { demo: true });
  await page.goto('/leave/new');
  await expect(page.getByText('In the demo you send the dates only')).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Reason/ })).toHaveCount(0);
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Sick/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Annual/ })).toBeVisible();
  let sent = '';
  await page.route('**/api/leave/requests', (route) => {
    sent = route.request().postData() ?? '';
    return route.fulfill({ status: 403, json: { error: 'Demo', code: 'DEMO_READ_ONLY' } });
  });
  await pickDate(page, 'From', [21, 12, 2026]);
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByText('This is turned off in the demo')).toBeVisible();
  expect(sent).toContain('Demo request');
});

test('approving and rejecting take no comment', async ({ page }) => {
  await prepareApp(page, ENGLISH);
  await mockApi(page, 'manager', { demo: true });
  const bodies: string[] = [];
  await page.route('**/api/leave/approvals/*/reject', (route) => {
    bodies.push(route.request().postData() ?? '');
    return route.fulfill({ status: 204 });
  });
  await page.goto('/approvals');
  const reject = page.getByRole('button', { name: 'Reject' }).first();
  await expect(reject).toBeVisible();
  await expect(page.locator('main').getByRole('textbox')).toHaveCount(0);
  await reject.click();
  await expect.poll(() => bodies).toEqual([expect.stringContaining('Demo request')]);
  await page.locator('main tbody a').first().click();
  await expect(page.getByText('Your decision')).toBeVisible();
  await expect(page.locator('main').getByRole('textbox')).toHaveCount(0);
});

test('language, theme and notifications change nothing for the next visitor', async ({ page }) => {
  await prepareApp(page, ENGLISH);
  await mockApi(page, 'employee', { demo: true });
  await page.goto('/home');
  await expect(page.getByText(BANNER.en)).toBeVisible();
  const { writes, errors } = watch(page);
  const inArabic = page.waitForRequest(
    (request) =>
      request.url().includes('/api/leave/overview') &&
      request.headers()['accept-language'] === 'ar',
  );
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await page.getByRole('radio', { name: 'العربية' }).click();
  await inArabic;
  await expect(page.getByText(BANNER.ar)).toBeVisible();
  await page.getByRole('button', { name: /^الإشعارات/ }).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('button', { name: 'مسح' })).toBeDisabled();
  await panel.getByRole('button').nth(2).click();
  await expect(panel).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});
