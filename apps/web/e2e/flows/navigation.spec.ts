// The menu follows permissions: reviewers and requesters reach Approvals and Request leave without typing a URL,
// on the desktop sidebar and, through "More", on the phone bar.
import type { RoleKey } from '@hrflow/shared';
import { expect, test } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';

const PHONE = { width: 390, height: 844 };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hrflow.locale', 'en');
  });
});

for (const role of ['manager', 'admin'] satisfies RoleKey[])
  test(`the ${role} sidebar has Approvals with its count, and Request leave`, async ({ page }) => {
    await mockApi(page, role);
    await page.goto('/dashboard');
    const menu = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(menu.getByRole('link', { name: 'Approvals 5' })).toBeVisible();
    await menu.getByRole('link', { name: 'Request leave' }).click();
    await expect(page).toHaveURL(/\/leave\/new$/);
    await menu.getByRole('link', { name: /^Approvals/ }).click();
    await expect(page).toHaveURL(/\/approvals$/);
  });

test('the phone bar shows Approvals with its count and the rest under More', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await mockApi(page, 'admin');
  await page.goto('/dashboard');
  const bar = page.getByRole('navigation', { name: 'Bottom navigation' });
  await expect(bar.getByRole('link', { name: /Approvals/ })).toContainText('5');
  await bar.getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('menuitem')).toHaveText([
    'Reports',
    'Home',
    'Request leave',
    'My requests',
    'My balances',
    'Employees',
    'Roles & permissions',
    'Company settings',
    'Activity log',
  ]);
  await page.getByRole('menuitem', { name: 'Request leave' }).click();
  await expect(page).toHaveURL(/\/leave\/new$/);
});
