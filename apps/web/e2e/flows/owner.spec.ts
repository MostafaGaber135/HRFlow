// BUG-F1 in the browser: another admin sees the owner's role, address and status locked with a reason and no
// Deactivate, and the owner hands the company over with a password and a code.
import type { EmployeeRow } from '@hrflow/shared';
import { expect, test, type Page } from '@playwright/test';
import { CHALLENGE, SAMPLE_CODE } from '../visual/account-fixtures';
import { typeCode } from '../visual/account-steps';
import { SAMPLE_EMPLOYEE_LIST } from '../visual/employee-fixtures';
import { mockApi, sessionUserId } from '../visual/screen-fixtures';
import { listField } from './pick';

const byName = (name: string) =>
  SAMPLE_EMPLOYEE_LIST.items.find((row) => row.name.en === name) as EmployeeRow;
const hoda = byName('Hoda Fathy');
const first = SAMPLE_EMPLOYEE_LIST.items[0] as EmployeeRow;

/** Hoda and a second admin; one of the two is the owner, and the signed-in admin is Hoda. */
async function openWithOwner(page: Page, owner: 'viewer' | 'other', locale = 'en') {
  await page.addInitScript((value) => {
    localStorage.setItem('hrflow.locale', value);
  }, locale);
  await mockApi(page, 'admin');
  const viewer = { ...hoda, id: sessionUserId('admin'), isOwner: owner === 'viewer' };
  const other = { ...first, role: hoda.role, isOwner: owner === 'other' };
  await page.route('/api/employees', (route) =>
    route.fulfill({
      json: {
        ...{ items: [viewer, other, byName('Omar Khaled')], total: 3, companyTotal: 3 },
        viewerIsOwner: owner === 'viewer',
      },
    }),
  );
  await page.goto('/admin/employees');
}
const openMenu = (page: Page, name: string) =>
  page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Actions' }).click();

test('BUG-F1 owner is protected: no Deactivate, and locked fields say why', async ({ page }) => {
  await openWithOwner(page, 'other');
  await expect(page.getByRole('row').filter({ hasText: first.name.en })).toContainText('Owner');
  await openMenu(page, first.name.en);
  await expect(page.getByRole('menuitem', { name: 'Deactivate' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Transfer ownership' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit employee' });
  await expect(listField(drawer, 'Role')).toBeDisabled();
  await expect(drawer.getByRole('switch')).toBeDisabled();
  await expect(drawer.getByRole('textbox', { name: 'Email' })).not.toBeEditable();
  await expect(drawer.getByText('Only the owner can change this')).toHaveCount(3);
});

test('BUG-F1 the owner transfers the company to another admin with a code', async ({ page }) => {
  await openWithOwner(page, 'viewer');
  const sent: { path: string; body: unknown }[] = [];
  await page.route('**/api/employees/*/transfer-ownership', (route) => {
    sent.push({
      path: new URL(route.request().url()).pathname,
      body: route.request().postDataJSON() as unknown,
    });
    return route.fulfill({ status: 204 });
  });
  await openMenu(page, 'Omar Khaled');
  await expect(page.getByRole('menuitem', { name: 'Transfer ownership' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await openMenu(page, first.name.en);
  await page.getByRole('menuitem', { name: 'Transfer ownership' }).click();
  const drawer = page.getByRole('dialog', { name: `Transfer ownership to ${first.name.en}` });
  await expect(drawer).toContainText('you stay a Company Admin');
  await drawer.locator('input[name=currentPassword]').fill('a-password');
  const asked = page.waitForRequest('**/api/auth/step-up');
  await drawer.locator('button[type=submit]').click();
  expect((await asked).postDataJSON()).toMatchObject({ action: 'transfer_ownership' });
  await typeCode(page, SAMPLE_CODE);
  await expect(page.getByText('Ownership transferred')).toBeVisible();
  expect(sent).toEqual([
    {
      path: `/api/employees/${first.id}/transfer-ownership`,
      body: { stepUp: { challengeId: CHALLENGE.challengeId, code: SAMPLE_CODE } },
    },
  ]);
});

test('BUG-F1 the locks read right in Arabic', async ({ page }) => {
  await openWithOwner(page, 'other', 'ar');
  const row = page.getByRole('row').filter({ hasText: first.name.ar });
  await expect(row).toContainText('المالك');
  await row.getByRole('button').click();
  await page.getByRole('menuitem').first().click();
  await expect(page.getByRole('dialog').getByText('لا يغيّر هذا إلا المالك')).toHaveCount(3);
});
