// Codes by e-mail against a mocked API: sign-up, unconfirmed sign-in, forgotten password and invite; a wrong code
// explains itself, a new one waits a minute, and links from e-mails carry no secret.
import { expect, test, type Page } from '@playwright/test';
import {
  CHALLENGE,
  INVITE_TOKEN,
  INVITED_EMAIL,
  SAMPLE_CODE,
  WRONG_CODE,
} from '../visual/account-fixtures';
import { openAccountStep, typeCode } from '../visual/account-steps';
import { mockApi } from '../visual/screen-fixtures';

const NEW_PASSWORD = 'A-brand-new-passw0rd';

/** Bodies sent to one endpoint; the shared mock still answers. */
function bodiesOf(page: Page, path: string): unknown[] {
  const bodies: unknown[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === `/api/auth/${path}`)
      bodies.push(request.postDataJSON());
  });
  return bodies;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('hrflow.locale')) localStorage.setItem('hrflow.locale', 'en');
  });
});

test('a forgotten password: address, code, new password, sign-in', async ({ page }) => {
  await mockApi(page);
  const asked = bodiesOf(page, 'password/forgot');
  const saved = bodiesOf(page, 'password/reset');
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByText("we'll send you a code")).toBeVisible();
  await page.getByRole('button', { name: 'Send the code' }).click();
  await expect(page.getByText('Enter a valid email address')).toBeVisible();
  await page.getByLabel('Email').fill('someone@nile-tech.example');
  await page.getByRole('button', { name: 'Send the code' }).click();
  await expect(page.getByText(/someone@nile-tech\.example.* has an account/)).toBeVisible();
  expect(asked).toEqual([{ email: 'someone@nile-tech.example', locale: 'en' }]);
  await typeCode(page, SAMPLE_CODE);
  const rules = page.getByRole('list', { name: 'What the password needs' });
  await expect(rules.getByRole('listitem')).toHaveCount(5);
  await page.getByLabel('New password').fill('short');
  await expect(page.getByText('Strength: Weak')).toBeVisible();
  await expect(rules.getByText('Lowercase (a–z): done')).toBeAttached();
  await expect(rules.getByText('At least 8 characters: missing')).toBeAttached();
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByText('Meet every rule below')).toBeVisible();
  await expect(page.getByLabel('New password')).toHaveAttribute('aria-invalid', 'true');
  expect(saved).toEqual([]);
  await page.getByLabel('New password').fill('nile-2026x');
  await expect(rules.getByText('Uppercase (A–Z): missing')).toBeAttached();
  await page.getByRole('button', { name: 'Save password' }).click();
  expect(saved).toEqual([]);
  await page.getByLabel('New password').fill(NEW_PASSWORD);
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('heading', { name: 'Password saved' })).toBeVisible();
  expect(saved).toEqual([expect.objectContaining({ password: NEW_PASSWORD, locale: 'en' })]);
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email')).toHaveValue('someone@nile-tech.example');
});

test('a wrong code says so, empties the boxes and brings the cursor back', async ({ page }) => {
  await mockApi(page);
  await openAccountStep(page, 'forgot-code');
  await typeCode(page, WRONG_CODE);
  await expect(page.getByRole('alert')).toContainText('not correct');
  await expect(page.getByLabel('Digit 1 of 6')).toBeFocused();
  await expect(page.getByLabel('Digit 1 of 6')).toHaveValue('');
  await page.getByLabel('Digit 1 of 6').press('ControlOrMeta+v');
  await typeCode(page, SAMPLE_CODE);
  await expect(page.getByLabel('New password')).toBeVisible();
});

test('another code can be asked for after a minute', async ({ page }) => {
  await page.clock.install();
  await mockApi(page);
  const asked = bodiesOf(page, 'resend-code');
  await openAccountStep(page, 'forgot-code');
  await expect(page.getByRole('button', { name: /New code in/ })).toBeDisabled();
  await page.clock.runFor(61_000);
  await page.getByRole('button', { name: 'Send a new code' }).click();
  await expect(page.getByText('A new code was sent')).toBeVisible();
  await expect(page.getByRole('button', { name: /New code in/ })).toBeDisabled();
  expect(asked).toEqual([{ challengeId: CHALLENGE.challengeId }]);
});

test('sign-up continues after the code, and going back keeps what was typed', async ({ page }) => {
  await mockApi(page);
  const asked = bodiesOf(page, 'sign-up');
  await openAccountStep(page, 'sign-up-code');
  await page.getByRole('button', { name: 'Change email' }).click();
  await expect(page.getByLabel('Company name')).toHaveValue('Nile');
  await page.getByLabel('Work email').fill('fixed@nile-tech.example');
  await page.getByRole('button', { name: 'Create company account' }).click();
  await expect(page.getByText(/fixed@nile-tech\.example/)).toBeVisible();
  expect(asked).toHaveLength(2);
  await typeCode(page, SAMPLE_CODE);
  await expect(page).not.toHaveURL(/signup/);
  await expect(page.getByText('Company account created')).toBeVisible();
});

test('signing in before confirming the address asks for the code', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/auth/sign-in', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ verification: CHALLENGE }),
    }),
  );
  await page.goto('/login');
  await page.getByLabel('Email').fill('someone@nile-tech.example');
  await page.getByRole('textbox', { name: 'Password' }).fill('the-right-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(page.getByLabel('Email')).toHaveValue('someone@nile-tech.example');
});

test('an invite shows its address read-only and hides the link from the address bar', async ({
  page,
}) => {
  await mockApi(page);
  await openAccountStep(page, 'invite-email');
  await expect(page.getByRole('heading', { name: 'Welcome to HRFlow' })).toBeVisible();
  expect(page.url()).toMatch(/\/accept-invite$/);
  const email = page.getByLabel('Email');
  await expect(email).toHaveValue(INVITED_EMAIL);
  await expect(email).not.toBeEditable();
});

test('the invite screens use invite words, not the reset ones', async ({ page }) => {
  await mockApi(page);
  const asked = bodiesOf(page, 'password/invite/code');
  await openAccountStep(page, 'invite-email');
  await page.getByRole('button', { name: 'Send the code' }).click();
  // The address and the digits are wrapped in direction marks, so match the words around them.
  await expect(page.getByText(/^We sent a .*6.*-digit code to .*mona\.ibrahim@/)).toBeVisible();
  await expect(page.getByText(/has an account/)).toHaveCount(0);
  expect(asked).toEqual([expect.objectContaining({ token: INVITE_TOKEN })]);
  await typeCode(page, SAMPLE_CODE);
  await expect(page.getByRole('heading', { name: 'Choose your password' })).toBeVisible();
  await expect(page.getByText("You'll use it with your email to sign in to HRFlow")).toBeVisible();
  await expect(page.getByText(/signed out on all your devices/)).toHaveCount(0);
});

test('after an invite is accepted, the sign-in page already has the address', async ({ page }) => {
  await mockApi(page);
  await openAccountStep(page, 'invite-done');
  await expect(page.getByRole('heading', { name: 'Your account is ready' })).toBeVisible();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email')).toHaveValue(INVITED_EMAIL);
  // Also after a reload, before anything was typed.
  await page.reload();
  await expect(page.getByLabel('Email')).toHaveValue(INVITED_EMAIL);
});

test('a replaced, expired or broken invite link says so', async ({ page }) => {
  await mockApi(page);
  for (const hash of ['x'.repeat(43), '%E0%A4%A', '']) {
    await page.goto(`/accept-invite#${hash}`);
    await expect(
      page.getByRole('heading', { name: 'This invite link no longer works' }),
    ).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveCount(0);
  }
});

test('"This wasn\'t me" acts only on the button, hides the link and leads to a new password', async ({
  page,
}) => {
  await mockApi(page);
  const sent = bodiesOf(page, 'not-me');
  // The same token shape as an invite; the mock accepts it once.
  await page.goto(`/not-me#${INVITE_TOKEN}`);
  await expect(page.getByRole('heading', { name: 'Secure your account' })).toBeVisible();
  expect(page.url()).toMatch(/\/not-me$/);
  await expect(page).toHaveTitle('Secure your account · HRFlow');
  expect(sent).toEqual([]);
  await page.getByRole('button', { name: 'Sign everyone out' }).click();
  await expect(page.getByRole('heading', { name: 'Everyone was signed out' })).toBeVisible();
  expect(sent).toEqual([{ token: INVITE_TOKEN }]);
  await page.getByRole('link', { name: 'Choose a new password' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
});

test('a used or broken "This wasn\'t me" link says so', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/not-me#${'x'.repeat(43)}`);
  await page.getByRole('button', { name: 'Sign everyone out' }).click();
  await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  for (const hash of ['../../etc', '']) {
    await page.goto(`/not-me#${hash}`);
    await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible();
  }
});

test('old reset links lead to the new page', async ({ page }) => {
  await mockApi(page);
  await page.goto('/reset-password#old-secret');
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
});

test('BUG-K4 an admin confirms, then a reset mail is sent and said so', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent: string[] = [];
  await page.route('**/api/employees/*/password-link', (route) => {
    sent.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).nth(1).click();
  await page.getByRole('menuitem', { name: 'Reset password' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('They will get an email');
  expect(sent).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Send reset email' }).click();
  await expect(page.getByText('Reset email sent')).toBeVisible();
  expect(sent).toHaveLength(1);
});

test('the saved language wins after sign-in, and a new choice is saved at once', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  const saved: unknown[] = [];
  await page.route('**/api/me/preferences', (route) => {
    saved.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/auth/refresh', async (route) => {
    await route.fallback();
  });
  await page.goto('/dashboard');
  await expect.poll(() => saved).toEqual([{ locale: 'en' }]);
  await page
    .getByRole('radio', { name: 'العربية' })
    .or(page.getByRole('button', { name: 'العربية' }))
    .first()
    .click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect.poll(() => saved.at(-1)).toEqual({ locale: 'ar' });
});

test('says when the e-mail with the code could not be sent, and starts again with a new code', async ({
  page,
}) => {
  await page.clock.install();
  await mockApi(page);
  let state = 'pending';
  const answered: string[] = [];
  await page.route('**/api/auth/code-mail', async (route) => {
    answered.push(state);
    const body = JSON.stringify({ mail: state });
    await route.fulfill({ status: 200, contentType: 'application/json', body });
    if (state === 'pending') state = 'failed';
  });
  await openAccountStep(page, 'forgot-code');
  const note = page.getByRole('alert').filter({ hasText: "We couldn't send the e-mail" });
  await expect(note).toBeHidden();
  await page.clock.runFor(2_500);
  await expect(note).toBeVisible();
  expect(answered.slice(0, 2)).toEqual(['pending', 'failed']);
  state = 'sent';
  await page.clock.runFor(61_000);
  await page.getByRole('button', { name: 'Send a new code' }).click();
  await expect.poll(() => answered.at(-1)).toBe('sent');
  await expect(note).toBeHidden();
});
