// A brand-new company adds and invites its first employee, with nothing mocked, even when it has no departments:
// the admin removes every department in Company settings, adds the first person without one, creates a department
// from the empty list for the second, and both accept their invites and sign in.
import { expect, type Page } from '@playwright/test';
import {
  acceptInvite,
  newAccount,
  pickSearched,
  signIn,
  signOut,
  signUp,
  speakEnglish,
  test,
  type Account,
} from './support';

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
  await expect(page.getByText('Check the highlighted fields.')).toBeVisible();
  await expect(drawer.getByText('Enter a name.')).toBeVisible();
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

test('a brand-new company adds and invites its first employee, with or without departments', async ({
  page,
  browser,
}) => {
  const admin = newAccount('first-hire');
  const first = newAccount('first-person');
  const second = newAccount('second-person');
  await signUp(page, 'First hire company', admin);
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
});
