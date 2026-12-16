// Forgotten passwords and invites against a mocked API: the same answer for every address, the link's secret
// leaves the address bar, a used link explains itself, and an admin can send a link from the employee's menu.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';

const PHONE = { width: 360, height: 640 };
const NEW_PASSWORD = 'a-brand-new-password';

async function mockPasswordApi(page: Page, path: 'forgot' | 'reset', status = 204) {
  const bodies: unknown[] = [];
  await page.route(`**/api/auth/password/${path}`, (route) => {
    bodies.push(route.request().postDataJSON());
    const error = { error: 'gone', code: 'LINK_INVALID' };
    return route.fulfill(
      status === 204
        ? { status }
        : { status, contentType: 'application/json', body: JSON.stringify(error) },
    );
  });
  return bodies;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hrflow.locale', 'en');
  });
});

test('asking for a link gives one neutral answer', async ({ page }) => {
  await mockApi(page);
  const sent = await mockPasswordApi(page, 'forgot');
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await page.getByLabel('Email').fill('someone@nile-tech.example');
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByRole('status')).toContainText(
    'If someone@nile-tech.example has an account',
  );
  expect(sent).toEqual([{ email: 'someone@nile-tech.example' }]);
  await page.getByRole('link', { name: 'Back to sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('a reset link hides its secret, checks the password and leads to sign-in', async ({
  page,
}) => {
  await mockApi(page);
  const sent = await mockPasswordApi(page, 'reset');
  await page.goto('/reset-password#secret-from-mail');
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  expect(page.url()).not.toContain('secret');
  await page.getByLabel('New password').fill('short');
  await page.getByRole('button', { name: 'Save password' }).click();
  expect(sent).toEqual([]);
  await page.reload();
  await page.getByLabel('New password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Sign in with your new password.')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(sent).toEqual([{ token: 'secret-from-mail', password: NEW_PASSWORD }]);
});

test('a used invite says so, and a newer link in the same tab works', async ({ page }) => {
  await mockApi(page);
  await mockPasswordApi(page, 'reset', 410);
  await page.goto('/accept-invite#used');
  await expect(page.getByRole('heading', { name: 'Welcome to HRFlow' })).toBeVisible();
  await page.getByLabel('New password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('alert')).toContainText('This link no longer works');
  await page.goto('/accept-invite#newer');
  await expect(page.getByLabel('New password')).toBeVisible();
  await page.goto('/login');
  await page.goto('/accept-invite');
  await expect(page.getByRole('link', { name: 'Send a new link' })).toBeVisible();
});

test('an admin sends a reset link from the employee menu', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent: string[] = [];
  await page.route('**/api/employees/*/password-link', (route) => {
    sent.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).nth(1).click();
  await page.getByRole('menuitem', { name: 'Reset password' }).click();
  await expect(page.getByText('Reset link sent')).toBeVisible();
  expect(sent).toHaveLength(1);
});

for (const locale of ['ar', 'en'] as const)
  test(`the password pages fit a small phone (${locale})`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.addInitScript((value) => {
      localStorage.setItem('hrflow.locale', value);
    }, locale);
    await mockApi(page);
    await mockPasswordApi(page, 'forgot');
    for (const path of ['/forgot-password', '/reset-password#token', '/accept-invite']) {
      await page.goto(path);
      const button = page.locator('main').getByRole(path.endsWith('invite') ? 'link' : 'button');
      await expect(button.last()).toBeInViewport({ ratio: 1 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
