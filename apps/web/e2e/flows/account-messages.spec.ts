// The terms box starts empty, refusals say how long to wait, a
// deactivated person is told so, and the code flows make no needless calls.
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_CODE } from '../visual/account-fixtures';
import { openAccountStep, typeCode } from '../visual/account-steps';
import { mockApi } from '../visual/screen-fixtures';

/** The paths under /api/auth asked for, in order. */
function authCalls(page: Page): string[] {
  const calls: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith('/api/auth/')) calls.push(pathname.replace('/api/auth/', ''));
  });
  return calls;
}

async function signInAnswering(page: Page, status: number, body: object): Promise<void> {
  await page.route('**/api/auth/sign-in', (route) => route.fulfill({ status, json: body }));
  await page.goto('/login');
  await page.locator('input[name=email]').fill('someone@nile-tech.example');
  await page.locator('input[name=password]').fill('A-long-passw0rd');
  await page.locator('button[type=submit]').click();
}

const speak = (page: Page, locale: 'ar' | 'en') =>
  page.addInitScript((chosen) => {
    localStorage.setItem('hrflow.locale', chosen);
  }, locale);

test('BUG-A1 the terms box starts empty, and signing up without it explains why', async ({
  page,
}) => {
  await speak(page, 'en');
  await mockApi(page);
  const calls = authCalls(page);
  await page.goto('/signup');
  const terms = page.getByRole('checkbox');
  await expect(terms).not.toBeChecked();
  await page.locator('input[name=companyName]').fill('Nile');
  await page.locator('input[name=fullName]').fill('Mona Ibrahim');
  await page.locator('input[name=email]').fill('someone@nile-tech.example');
  await page.locator('input[name=password]').fill('A-long-passw0rd');
  await page.locator('button[type=submit]').click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(terms).toHaveAttribute('aria-invalid', 'true');
  expect(calls).not.toContain('sign-up');
  await terms.check();
  await page.locator('button[type=submit]').click();
  await expect(page.locator('[data-slot=otp-input]')).toBeVisible();
});

test('BUG-A5 a new password without a session never calls sign-out', async ({ page }) => {
  await speak(page, 'en');
  await mockApi(page);
  const calls = authCalls(page);
  await openAccountStep(page, 'forgot-done');
  expect(calls).toContain('password/reset');
  expect(calls).not.toContain('sign-out');
});

test('BUG-A5 a refused sign-out counts as signed out', async ({ page }) => {
  await speak(page, 'en');
  await mockApi(page, 'employee');
  await page.route('**/api/auth/sign-out', (route) =>
    route.fulfill({ status: 403, json: { error: 'Refused.', code: 'CSRF_FAILED' } }),
  );
  await page.goto('/home');
  await page.evaluate(() => (document.cookie = 'hrflow_csrf=token; path=/'));
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
});

test('one code screen asks about its mail once, also after a look at the mailbox', async ({
  page,
}) => {
  await speak(page, 'en');
  await mockApi(page);
  const calls = authCalls(page);
  await page.clock.install();
  await openAccountStep(page, 'forgot-code');
  await page.clock.runFor(40_000);
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
  await typeCode(page, SAMPLE_CODE);
  await expect(page.locator('input[name=password]')).toBeVisible();
  expect(calls.filter((path) => path === 'code-mail')).toHaveLength(1);
});

test('F-20 a deactivated person with the right password is told so', async ({ page }) => {
  await speak(page, 'en');
  await mockApi(page);
  await signInAnswering(page, 403, { error: 'Deactivated.', code: 'ACCOUNT_DEACTIVATED' });
  await expect(page.locator('[data-sonner-toast]')).toHaveText(
    'This account is deactivated. Contact your company admin',
  );
});

for (const [locale, text] of [
  ['en', 'Too many failed attempts. Try again in 13 minutes'],
  ['ar', 'محاولات كثيرة غير ناجحة. حاول مرة أخرى بعد 13 دقيقة'],
] as const)
  test(`BUG-B2 a locked sign-in names the real wait in ${locale}`, async ({ page }) => {
    await speak(page, locale);
    await mockApi(page);
    await signInAnswering(page, 429, {
      error: 'Locked.',
      code: 'ACCOUNT_LOCKED',
      retryAfterSeconds: 760,
    });
    await expect(page.locator('[data-sonner-toast]')).toHaveText(text);
  });
