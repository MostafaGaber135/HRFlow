// Accounts end to end: codes through real mail, every old session closed, the profile with its picture, password and
// address, several tabs on one session, and reports of the sample company as real files.
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { samplePicture } from '../visual/profile-fixtures';
import {
  type Account,
  confirmWithCode,
  enterMailedCode,
  mailWith,
  newAccount,
  replacePassword,
  signIn,
  signOut,
  signUp,
  speakEnglish,
  SUBJECTS,
  test,
} from './support';

async function expectRefused(page: Page, { email, password }: Account): Promise<void> {
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
}

test('sign-up ends with a welcome, and a forgotten password ends the open sessions', async ({
  page,
  browser,
}) => {
  const admin = newAccount('forgetful');
  await signUp(page, 'Reset company', admin);
  await mailWith(admin.email, SUBJECTS.welcome);
  const context = await browser.newContext();
  await speakEnglish(context);
  const elsewhere = await context.newPage();
  await elsewhere.goto('/forgot-password');
  await elsewhere.getByRole('textbox', { name: 'Email' }).fill(admin.email);
  const renewed = { ...admin, password: `${admin.password}-new` };
  await replacePassword(elsewhere, renewed);
  await mailWith(admin.email, SUBJECTS.passwordChanged);
  await context.close();

  await page.reload();
  await expect(page).toHaveURL(/\/login/);
  await expectRefused(page, admin);
  await signIn(page, renewed);
});

/** The current password, the new one, then the code mailed to the account's address. */
async function changePassword(
  page: Page,
  account: string,
  from: string,
  to: string,
): Promise<void> {
  await page.getByRole('button', { name: 'Change password' }).click();
  const drawer = page.getByRole('dialog');
  await drawer.locator('input[name=newPassword]').fill(to);
  await confirmWithCode(page, account, from);
  await expect(drawer).toHaveCount(0);
}

/** The new address and the password, a code from the current mailbox, then one from the new mailbox. */
async function changeEmail(
  page: Page,
  from: string,
  password: string,
  email: string,
): Promise<void> {
  await page.getByRole('button', { name: 'Change email' }).click();
  await page.locator('input[name=email]').fill(email);
  await confirmWithCode(page, from, password);
  await enterMailedCode(page, email, SUBJECTS.emailCode);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('the profile: a picture, a new password, a new address and the other devices', async ({
  page,
  browser,
}) => {
  const admin = newAccount('profile');
  await signUp(page, 'Profile company', admin);
  const context = await browser.newContext();
  await speakEnglish(context);
  const phone = await context.newPage();
  await signIn(phone, admin);

  await page.goto('/profile');
  await page.getByTestId('picture-file').setInputFiles({
    name: 'me.png',
    mimeType: 'image/png',
    buffer: samplePicture(300, 200),
  });
  await page.getByRole('button', { name: 'Save picture' }).click();
  await expect(page.locator('header img[src^="data:image/webp"]')).toBeVisible();
  await page.goto('/admin/employees');
  await expect(page.getByRole('table').locator('img[src^="data:image/webp"]')).toBeVisible();

  await page.goto('/profile');
  await expect(page.locator('#main').getByRole('listitem')).toHaveCount(2);
  await page.getByRole('button', { name: 'Sign out of other devices' }).click();
  await confirmWithCode(page, admin.email, admin.password);
  await expect(page.locator('#main').getByRole('listitem')).toHaveCount(1);
  await phone.reload();
  await expect(phone).toHaveURL(/\/login/);
  await context.close();

  const renewed = { email: newAccount('moved').email, password: `${admin.password}-new` };
  await changePassword(page, admin.email, admin.password, renewed.password);
  await changeEmail(page, admin.email, renewed.password, renewed.email);
  await mailWith(admin.email, SUBJECTS.emailChanged);
  await signOut(page);
  await expectRefused(page, admin);
  await signIn(page, renewed);
});

const ADMIN_PAGES = [
  '/dashboard',
  '/approvals',
  '/team',
  '/reports',
  '/admin/employees',
  '/admin/roles',
  '/admin/settings',
  '/home',
  '/leave/new',
  '/requests',
  '/profile',
];

async function openEveryPage(page: Page): Promise<void> {
  for (const path of ADMIN_PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
}

// One test for both: the server takes five sign-ups an hour from one address, and all tests share theirs.
test('every page opens, and several tabs share one session', async ({ page, context }) => {
  await signUp(page, 'Tabs company', newAccount('tabs'));
  await openEveryPage(page);
  const tabs = await Promise.all([context.newPage(), context.newPage(), context.newPage()]);
  await Promise.all(tabs.map((tab) => tab.goto('/admin/employees')));
  for (const tab of tabs) await expect(tab.getByText('1 of 1')).toBeVisible();
  await Promise.all([page, ...tabs].map((tab) => tab.reload()));
  for (const tab of tabs) await expect(tab.getByText('1 of 1')).toBeVisible();
  await signOut(page);
  for (const tab of tabs) await expect(tab).toHaveURL(/\/login/);
});

test('the sample company exports its report as PDF and Excel', async ({ page }) => {
  const password = process.env.SEED_DEFAULT_PASSWORD;
  test.skip(!password, 'SEED_DEFAULT_PASSWORD is not set');
  await signIn(page, { email: 'hoda.fathy@nile-tech.example', password: password ?? '' });
  await page.goto('/reports');
  for (const [button, signature] of [
    [/PDF/, '%PDF'],
    [/Excel/, 'PK'],
  ] as const) {
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: button }).click();
    const file = readFileSync(await (await download).path());
    expect(file.subarray(0, signature.length).toString('latin1')).toBe(signature);
  }
});
