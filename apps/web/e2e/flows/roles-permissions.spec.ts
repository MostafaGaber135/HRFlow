// Signed-in flows against a mocked API: users are kept out of screens they lack the permission for, and the
// roles matrix shows Discard / Save changes only for unsaved edits, sends just the changed role, and confirms.
import type { UpdateRolePermissionsInput } from '@hrflow/shared';
import { expect, test } from '@playwright/test';
import { mockApi, SAMPLE_ROLES } from '../visual/screen-fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hrflow.locale', 'en');
  });
});

test('an employee opening the roles screen is told they have no access, with a way back', async ({
  page,
}) => {
  await mockApi(page, 'employee');
  await page.goto('/admin/roles');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Roles & permissions' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Go to the first page' }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('a manager opening company settings is told they have no access', async ({ page }) => {
  await mockApi(page, 'manager');
  await page.goto('/admin/settings');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
});

test('the Company Admin edits, discards and saves the matrix', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent: UpdateRolePermissionsInput[] = [];
  await page.route('**/api/roles/permissions', async (route) => {
    const body = route.request().postDataJSON() as UpdateRolePermissionsInput;
    sent.push(body);
    const saved = SAMPLE_ROLES.map((role) =>
      body.roles.find((change) => change.roleId === role.id)
        ? { ...role, permissions: body.roles[0]?.permissions ?? [] }
        : role,
    );
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(saved),
    });
  });
  await page.goto('/admin/roles');
  const save = page.getByRole('button', { name: 'Save changes' });
  const teamAttendanceForEmployee = page.getByRole('checkbox', {
    name: 'View team attendance — Employee',
  });
  await expect(save).toHaveCount(0);
  await expect(
    page.getByRole('checkbox', { name: 'Check in and out — Company Admin' }),
  ).toBeDisabled();

  await teamAttendanceForEmployee.click();
  await expect(save).toBeVisible();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(save).toHaveCount(0);
  await expect(teamAttendanceForEmployee).not.toBeChecked();

  await teamAttendanceForEmployee.click();
  await save.click();
  await expect(page.getByText('Permissions saved')).toBeVisible();
  await expect(save).toHaveCount(0);
  await expect(teamAttendanceForEmployee).toBeChecked();
  expect(sent).toEqual([
    { roles: [{ roleId: SAMPLE_ROLES[0]?.id, permissions: ['att.self', 'lv.req', 'att.team'] }] },
  ]);
});
