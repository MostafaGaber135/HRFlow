// Departments against a mocked API: Company settings lists, renames, deletes (saying who loses their department) and
// adds them; the employee drawer adds a person without a department when the company has none; a refused submit
// always says why; and "No department" filters the employee list.
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_DEPARTMENT_ROWS, SAMPLE_FORM_OPTIONS } from '../visual/employee-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { listField, pick } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

/** Keeps every change sent to /api/departments… and /api/employees, answered as the server would. */
async function recordChanges(page: Page): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) => url.pathname.startsWith('/api/departments') || url.pathname === '/api/employees',
    (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fallback();
      const url = new URL(request.url());
      const body: unknown = request.postData() ? request.postDataJSON() : null;
      sent.push({ method: request.method(), path: url.pathname + url.search, body });
      if (request.method() === 'DELETE') return route.fulfill({ status: 204 });
      const names = body as { nameAr: string; nameEn: string };
      return route.fulfill({
        status: request.method() === 'POST' ? 201 : 200,
        json: { id: SAMPLE_DEPARTMENT_ROWS[0]?.id, name: { ar: names.nameAr, en: names.nameEn } },
      });
    },
  );
  return sent;
}

test('Company settings renames, deletes and adds departments', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordChanges(page);
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/settings');
  await page.getByLabel('Address').waitFor();
  const list = page.getByRole('list', { name: 'Departments' });
  const first = SAMPLE_DEPARTMENT_ROWS[0];
  if (!first) throw new Error('no sample department');
  await expect(list.getByRole('listitem')).toHaveCount(SAMPLE_DEPARTMENT_ROWS.length);
  await expect(list.getByRole('listitem').first()).toContainText('4 people');

  await page.getByRole('button', { name: `Rename ${first.name.en}` }).click();
  await list.getByRole('textbox', { name: 'Name in English' }).fill('Software');
  await list.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Department renamed')).toBeVisible();

  await page.getByRole('button', { name: `Delete ${first.name.en}` }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('4 people belong to it and will be left without a department');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Department deleted')).toBeVisible();

  await page.getByRole('textbox', { name: 'Name in Arabic' }).last().fill('الجودة');
  await page.getByRole('button', { name: 'Add department' }).click();
  await expect(page.getByText('Department added')).toBeVisible();

  expect(sent).toEqual([
    {
      method: 'PATCH',
      path: `/api/departments/${first.id}`,
      body: { nameAr: first.name.ar, nameEn: 'Software' },
    },
    { method: 'DELETE', path: `/api/departments/${first.id}?unassign=true`, body: null },
    { method: 'POST', path: '/api/departments', body: { nameAr: 'الجودة', nameEn: '' } },
  ]);
});

test('a company without departments adds a person with no department', async ({ page }) => {
  await mockApi(page, 'admin');
  await page.route('**/api/employees/form-options', (route) =>
    route.fulfill({ json: { ...SAMPLE_FORM_OPTIONS, departments: [] } }),
  );
  const sent = await recordChanges(page);
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await expect(listField(drawer, 'Department')).toHaveText('No department');
  await drawer.getByRole('textbox', { name: 'Full name (Arabic)' }).fill('منى إبراهيم');
  await drawer.getByRole('textbox', { name: 'Email' }).fill('mona.first@nile-tech.example');
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    method: 'POST',
    body: { departmentId: null, email: 'mona.first@nile-tech.example' },
  });
});

test('a refused submit always says why: every field and a toast', async ({ page }) => {
  await mockApi(page, 'admin');
  await page.route('**/api/employees/form-options', (route) =>
    route.fulfill({ json: { ...SAMPLE_FORM_OPTIONS, departments: [], roles: [] } }),
  );
  const sent = await recordChanges(page);
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(page.getByText('Check the highlighted fields')).toBeVisible();
  await expect(drawer.getByText('Enter a name')).toBeVisible();
  await expect(drawer.getByText('Enter a valid email address')).toBeVisible();
  // No role could be chosen (the company has none): that, too, is said under its field.
  await expect(
    drawer.locator('[data-slot=field-error]', { hasText: 'Choose a role' }),
  ).toBeVisible();
  expect(sent).toEqual([]);
});

test('"No department" filters the employee list', async ({ page }) => {
  await mockApi(page, 'admin');
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/employees?')) asked.push(new URL(request.url()).search);
  });
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/employees');
  await pick(page, listField(page, 'Department'), 'No department');
  await expect.poll(() => asked).toContain('?departmentId=none');
});
