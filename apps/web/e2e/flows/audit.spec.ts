// BUG-F5 in the browser: the activity log opens from the menu, Company settings and an employee's sensitive details;
// its filters and pages are asked of the server; people without audit.view get neither the page nor a link.
import { expect, test, type Page } from '@playwright/test';
import { AUDIT_ACTIONS, AUDIT_PAGE_SIZE, DEFAULT_ROLE_PERMISSIONS } from '@hrflow/shared';
import { mockApi, sessionFor } from '../visual/screen-fixtures';
import { listField, pick } from './pick';

const LOG = 'Activity log';

async function openAs(page: Page, path: string, { audit = true, locale = 'en' } = {}) {
  await page.addInitScript((value) => {
    localStorage.setItem('hrflow.locale', value);
  }, locale);
  await mockApi(page, 'admin');
  if (!audit)
    await page.route('**/api/auth/refresh', async (route) => {
      const session = sessionFor('admin');
      session.user.permissions = DEFAULT_ROLE_PERMISSIONS.admin.filter(
        (key) => key !== 'audit.view',
      );
      await route.fulfill({ json: session });
    });
  await page.goto(path);
}

const askedOf = (page: Page, part: string) =>
  page.waitForRequest(
    (request) => request.url().includes('/api/audit?') && request.url().includes(part),
  );

test('BUG-F5 the filters and the pages are asked of the server', async ({ page }) => {
  await openAs(page, '/admin/audit');
  await expect(page.getByRole('heading', { level: 1, name: LOG })).toBeVisible();
  const edited = page.getByRole('row', { name: /Employee details edited/ });
  await expect(edited).toContainText('mobile and role');
  const pager = page.getByRole('navigation', { name: 'Activity log pages' });
  await expect(pager).toContainText(new RegExp(`1–25\\W* of ${String(AUDIT_ACTIONS.length)}`));
  await expect(pager.getByRole('button', { name: 'Previous' })).toBeDisabled();
  for (let next = 2; next <= Math.ceil(AUDIT_ACTIONS.length / AUDIT_PAGE_SIZE); next += 1) {
    const asked = askedOf(page, `page=${String(next)}`);
    await pager.getByRole('button', { name: 'Next' }).click();
    await asked;
  }
  await expect(pager.getByRole('button', { name: 'Next' })).toBeDisabled();

  // A new filter starts at the first page and leaves only its own actions to choose from.
  const holidays = askedOf(page, 'entity=holiday');
  await pick(page, listField(page, 'About'), 'Holidays');
  expect((await holidays).url()).toContain('page=1');
  await expect(page.getByRole('row')).toHaveCount(6);
  await listField(page, 'Action').click();
  await expect(page.getByRole('option')).toHaveText([
    'All actions',
    'Holiday added',
    'Holiday edited',
    'Holiday deleted',
    'Official holidays added',
    'Holidays imported',
  ]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('row')).toHaveCount(26);
});

test('BUG-F5 the dates reach the server as calendar days', async ({ page }) => {
  await openAs(page, '/admin/audit');
  const from = (part: string) => page.getByRole('combobox', { name: `From: ${part}` });
  await pick(page, from('day'), '05');
  await pick(page, from('month'), '12');
  const asked = askedOf(page, 'from=2026-12-05');
  await pick(page, from('year'), '2026');
  await asked;
});

test('BUG-F5 Company settings and the sensitive details link to it', async ({ page }) => {
  await openAs(page, '/admin/settings');
  await page.getByRole('main').getByRole('link', { name: 'activity log' }).click();
  await expect(page).toHaveURL(/\/admin\/audit$/);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'activity log' }).click();
  await expect(page).toHaveURL(/\/admin\/audit$/);
});

test('BUG-F5 without audit.view there is no page, menu item or link', async ({ page }) => {
  await openAs(page, '/admin/audit', { audit: false });
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('link', { name: LOG })).toHaveCount(0);
  await page.goto('/admin/settings');
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'activity log' })).toHaveCount(0);
});

test('BUG-F5 reads right to left in Arabic', async ({ page }) => {
  await openAs(page, '/admin/audit', { locale: 'ar' });
  await expect(page.getByRole('heading', { level: 1, name: 'سجل النشاط' })).toBeVisible();
  await expect(page.getByRole('row', { name: /تعديل بيانات موظف/ })).toContainText(
    'رقم الموبايل والدور',
  );
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});
