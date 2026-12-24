// A brand-new company adds and invites its first employee, with nothing mocked, even when it has no departments:
// the admin removes every department in Company settings, adds the first person without one, creates a department
// from the empty list for the second, and both accept their invites and sign in. Before that, every page opens and
// several tabs share one session; at the end one of the two is deactivated while using the app. All in one story,
// because the server takes only five sign-ups an hour from one address.
import { type Browser, type BrowserContext, expect, type Page } from '@playwright/test';
import { draftPayroll } from './payroll-steps';
import {
  acceptInvite,
  newAccount,
  openEveryPage,
  pickSearched,
  signIn,
  signOut,
  signUp,
  speakEnglish,
  test,
  type Account,
} from './support';

async function shareOneSession(page: Page, context: BrowserContext, admin: Account): Promise<void> {
  const tabs = await Promise.all([context.newPage(), context.newPage(), context.newPage()]);
  await Promise.all(tabs.map((tab) => tab.goto('/admin/employees')));
  for (const tab of tabs) await expect(tab.getByText('1 of 1')).toBeVisible();
  await Promise.all([page, ...tabs].map((tab) => tab.reload()));
  for (const tab of tabs) await expect(tab.getByText('1 of 1')).toBeVisible();
  await signOut(page);
  for (const tab of tabs) await expect(tab).toHaveURL(/\/login/);
  await Promise.all(tabs.map((tab) => tab.close()));
  await signIn(page, admin);
}

async function removeEveryDepartment(page: Page): Promise<void> {
  await page.goto('/admin/settings');
  const list = page.getByRole('list', { name: 'Departments' });
  await expect(list.getByRole('listitem').first()).toBeVisible();
  while ((await list.getByRole('listitem').count()) > 0) {
    const before = await list.getByRole('listitem').count();
    await list
      .getByRole('button', { name: /^Delete / })
      .first()
      .click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
    await expect(list.getByRole('listitem')).toHaveCount(before - 1);
  }
  await expect(
    page.getByText('No departments yet. Add one, or add people without a department.'),
  ).toBeVisible();
}

async function openAddDrawer(page: Page) {
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  return page.getByRole('dialog', { name: 'Add and invite employee' });
}

async function fillPerson(page: Page, nameAr: string, email: string) {
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await drawer.getByRole('textbox', { name: 'Full name (Arabic)' }).fill(nameAr);
  await drawer.getByRole('textbox', { name: 'Email' }).fill(email);
}

async function addWithoutDepartment(page: Page, person: Account): Promise<void> {
  const drawer = await openAddDrawer(page);
  // A refused submit says why, and nothing is sent.
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(page.getByText('Check the highlighted fields')).toBeVisible();
  await expect(drawer.getByText('Enter a name')).toBeVisible();
  await fillPerson(page, 'منى إبراهيم', person.email);
  await expect(drawer.getByRole('combobox', { name: 'Department', exact: true })).toHaveText(
    'No department',
  );
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(page.getByText(/An invite was sent/)).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: person.email })).toContainText('—');
}

async function addWithNewDepartment(page: Page, person: Account): Promise<void> {
  const drawer = await openAddDrawer(page);
  await fillPerson(page, 'عمر فاروق', person.email);
  await drawer.getByRole('combobox', { name: 'Department', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'No departments yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Create department' }).click();
  await page.getByRole('textbox', { name: 'Name in Arabic' }).fill('المبيعات');
  await page.getByRole('textbox', { name: 'Name in English' }).fill('Sales');
  await page.getByRole('button', { name: 'Create department' }).click();
  await expect(page.getByText('Department created')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer.getByRole('combobox', { name: 'Department', exact: true })).toHaveText(
    'Sales',
  );
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(page.getByText(/An invite was sent/)).toBeVisible();
}

/** F-21: a person at work in the app is deactivated; their very next click ends at the sign-in page. */
async function deactivationCutsOff(browser: Browser, page: Page, admin: Account, person: Account) {
  const context = await browser.newContext();
  await speakEnglish(context);
  const tab = await context.newPage();
  await signIn(tab, person);
  await signIn(page, admin);
  await page.goto('/admin/employees');
  const row = page.getByRole('row').filter({ hasText: person.email });
  await row.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Account deactivated')).toBeVisible();
  const refused = tab.waitForResponse((response) => response.status() === 401);
  // No reload: the access token in this tab's memory is still inside its 15 minutes.
  await tab.getByRole('link', { name: 'My requests' }).first().click();
  await refused;
  await expect(tab).toHaveURL(/\/login/);
  await tab.getByRole('textbox', { name: 'Email' }).fill(person.email);
  await tab.getByRole('textbox', { name: 'Password', exact: true }).fill(person.password);
  await tab.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(tab.getByText(/This account is deactivated/)).toBeVisible();
  await context.close();
}

test('a brand-new company adds and invites its first employee, with or without departments', async ({
  page,
  browser,
  context,
}) => {
  const admin = newAccount('first-hire');
  const first = newAccount('first-person');
  const second = newAccount('second-person');
  await signUp(page, 'First hire company', admin);
  await openEveryPage(page);
  await draftPayroll(page, 'Nora Adel');
  await shareOneSession(page, context, admin);
  await removeEveryDepartment(page);
  await addWithoutDepartment(page, first);
  await addWithNewDepartment(page, second);

  // The filter finds the person without a department, and only them.
  await pickSearched(page, 'Department', 'No department');
  await expect(page.getByRole('row').filter({ hasText: first.email })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: second.email })).toHaveCount(0);
  await signOut(page);

  for (const person of [first, second]) {
    const context = await browser.newContext();
    await speakEnglish(context);
    const tab = await context.newPage();
    await acceptInvite(tab, person);
    await signIn(tab, person);
    await expect(tab).toHaveURL(/\/home$/);
    await context.close();
  }
  await deactivationCutsOff(browser, page, admin, second);
});
