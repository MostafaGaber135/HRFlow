// Passwords and sessions end to end: a forgotten password through real mail, every old session closed, a used link
// refused, several tabs on one session, and reports of the sample company as real files.
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import {
  mailedLink,
  newAccount,
  setPassword,
  signIn,
  signOut,
  signUp,
  speakEnglish,
  test,
} from './support';

async function askForLink(page: Page, email: string): Promise<void> {
  await page.goto('/forgot-password');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
}

test('a forgotten password is replaced once and ends the open sessions', async ({
  page,
  browser,
}) => {
  const admin = newAccount('forgetful');
  await signUp(page, 'Reset company', admin);
  const context = await browser.newContext();
  await speakEnglish(context);
  const elsewhere = await context.newPage();
  await askForLink(elsewhere, admin.email);
  const link = await mailedLink(admin.email);
  const renewed = { ...admin, password: `${admin.password}-new` };
  await setPassword(elsewhere, link, renewed.password);
  await expect(elsewhere).toHaveURL(/\/login$/);

  await page.reload();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole('textbox', { name: 'Email' }).fill(admin.email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(admin.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
  await signIn(page, renewed);

  await setPassword(elsewhere, link, admin.password);
  await expect(elsewhere.getByText('This link no longer works')).toBeVisible();
  await context.close();
});

test('several tabs share one session, also when they open at the same moment', async ({
  page,
  context,
}) => {
  await signUp(page, 'Tabs company', newAccount('tabs'));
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
];

test('every page opens without errors or blocked content', async ({ page }) => {
  await signUp(page, 'Tour company', newAccount('tour'));
  for (const path of ADMIN_PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});
