// One session in several tabs, against a mocked API: signing out reaches every tab, an ended session leads to the
// sign-in page, and a lost connection does not sign anybody out.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const EXPIRED = { error: 'Sign in again.', code: 'SESSION_EXPIRED' };

async function openApp(page: Page, path: string): Promise<void> {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto(path);
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

/** Leave data now needs a new access token, and renewing one fails on the way. */
async function loseConnection(page: Page): Promise<void> {
  await page.route('**/api/leave/**', (route) => route.fulfill({ status: 401, json: EXPIRED }));
  await page.route('**/api/auth/refresh', (route) => route.abort());
}

test('signing out in one tab signs out the others', async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await openApp(first, '/home');
  await openApp(second, '/requests');
  await second.route('**/api/auth/refresh', (route) =>
    route.fulfill({ status: 401, json: EXPIRED }),
  );
  await first.route('**/api/auth/sign-out', (route) => route.fulfill({ status: 204 }));
  await first.getByRole('button', { name: 'Sign out' }).click();
  await expect(first).toHaveURL(/\/login$/);
  await expect(second).toHaveURL(/\/login\?redirect=%2Frequests$/);
});

test('an ended session leads to the sign-in page and back', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  let refreshes = 0;
  // The first renewal opens the page; the one its refused data request asks for finds the session over.
  await page.route('**/api/auth/refresh', (route) => {
    refreshes += 1;
    return refreshes === 1 ? route.fallback() : route.fulfill({ status: 401, json: EXPIRED });
  });
  await page.route('**/api/leave/**', (route) => route.fulfill({ status: 401, json: EXPIRED }));
  await page.goto('/requests');
  await expect(page).toHaveURL(/\/login\?redirect=%2Frequests$/);
});

test('a lost connection while renewing signs nobody out', async ({ page }) => {
  await openApp(page, '/home');
  await loseConnection(page);
  await page.getByRole('link', { name: 'My requests' }).first().click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page).toHaveURL(/\/requests$/);
});

test('signing out without a connection says so and stays signed in', async ({ page }) => {
  await openApp(page, '/home');
  await page.route('**/api/auth/sign-out', (route) => route.abort());
  // The readable half of a real session's cookies; without it there is no session to end.
  await page.evaluate(() => (document.cookie = 'hrflow_csrf=token; path=/'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.locator('[data-sonner-toast]')).toBeVisible();
  await expect(page).toHaveURL(/\/home$/);
});
