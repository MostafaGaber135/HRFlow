// What every form shares, against a mocked API: required fields are marked, explained and announced; errors sit in
// one place; and the small fixes of the sign-in, sign-up, employee, department and change-email forms.
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_DEPARTMENT_ROWS } from '../visual/employee-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { listField } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { locale: 'ar', theme: 'light', reference: 'prototype' } as const;
type Role = 'admin' | 'manager' | 'employee' | undefined;

async function open(
  page: Page,
  role: Role,
  path: string,
  setup: typeof EN_LIGHT | typeof AR_LIGHT,
) {
  await prepareApp(page, setup);
  await mockApi(page, role);
  await page.goto(path);
}

const requiredNames = (page: Page) =>
  page.locator('[aria-required=true]').evaluateAll((fields) => fields.length);

for (const [path, role, count] of [
  ['/login', undefined, 2],
  ['/signup', undefined, 5],
  ['/forgot-password', undefined, 1],
  ['/leave/new', 'employee', 3],
  ['/profile', 'employee', 2],
] as const) {
  test(`BUG-C2 ${path} marks its required fields, explains the star and announces them`, async ({
    page,
  }) => {
    await open(page, role, path, EN_LIGHT);
    await expect(page.locator('[data-slot=required-legend]')).toHaveText('* Required');
    await expect.poll(() => requiredNames(page)).toBe(count);
  });
}

test('BUG-C2 the employee drawer marks name, email, role and hire date, in Arabic too', async ({
  page,
}) => {
  await open(page, 'admin', '/admin/employees', AR_LIGHT);
  await page.getByRole('button', { name: 'إضافة موظف ودعوته' }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.locator('[data-slot=required-legend]')).toHaveText('* حقل مطلوب');
  await expect(drawer.locator('[aria-required=true]')).toHaveCount(4);
});

test('BUG-A4 empty sign-in: each error is under its own field', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page, undefined, '/login', EN_LIGHT);
  await page.locator('button[type=submit]').click();
  for (const name of ['email', 'password']) {
    const input = page.locator(`input[name=${name}]`);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    const error = page.locator(
      `#${escapedId((await input.getAttribute('aria-describedby')) ?? '')}`,
    );
    const [box, message] = [await input.boundingBox(), await error.boundingBox()];
    expect(message?.y).toBeGreaterThanOrEqual((box?.y ?? 0) + (box?.height ?? 0));
  }
});

/** React's ids hold characters a selector must escape. */
function escapedId(id: string) {
  return id.replace(/[^\w-]/g, (char) => `\\${char}`);
}

test('BUG-A3 the empty sign-up password shows no dots', async ({ page }) => {
  await open(page, undefined, '/signup', EN_LIGHT);
  await expect(page.locator('input[name=password]')).not.toHaveAttribute('placeholder', /•/);
});

test('BUG-B5 a long country code is not cut', async ({ page }) => {
  await open(page, 'employee', '/profile', EN_LIGHT);
  const country = page.getByRole('combobox', { name: /^Country code/ });
  await country.click();
  await page.getByRole('option', { name: /Saudi Arabia/ }).click();
  await expect(country).toHaveText('+966');
  const cut = await country.evaluate((button) =>
    [button, ...button.querySelectorAll('span')].some(
      (node) =>
        node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible',
    ),
  );
  expect(cut).toBe(false);
});

test('BUG-B6 BUG-B7 changing the address: hints for password managers, and both codes explained', async ({
  page,
}) => {
  await open(page, 'employee', '/profile', EN_LIGHT);
  await page.getByRole('button', { name: 'Change email' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toContainText('the first goes to your current email');
  await expect(drawer).toContainText('the second to the new email');
  await expect(drawer.locator('input[autocomplete=username]')).toHaveValue(/@/);
  await expect(drawer.locator('input[name=email]')).toHaveAttribute('autocomplete', 'off');
  await expect(drawer.locator('input[name=email]')).toHaveValue('');
  await expect(drawer.locator('input[name=currentPassword]')).toHaveAttribute(
    'autocomplete',
    'new-password',
  );
});

test('BUG-C1 a department that does not exist yet is created from the list and picked', async ({
  page,
}) => {
  await open(page, 'admin', '/admin/employees', EN_LIGHT);
  const sent: unknown[] = [];
  await page.route('**/api/departments', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: SAMPLE_DEPARTMENT_ROWS[2] });
  });
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await listField(drawer, 'Department').click();
  const search = page.getByRole('combobox', { name: 'Search departments' });
  await search.fill('Quality');
  await expect(page.getByRole('option')).toHaveText("Create 'Quality'");
  await search.press('Enter');
  await expect(page.getByText('Department created')).toBeVisible();
  expect(sent).toEqual([{ nameAr: 'Quality', nameEn: '' }]);
  await expect(listField(drawer, 'Department')).toHaveText(
    SAMPLE_DEPARTMENT_ROWS[2]?.name.en ?? '',
  );
});

test('BUG-C6 the department line keeps its order around an Arabic name', async ({ page }) => {
  await open(page, 'admin', '/admin/settings', EN_LIGHT);
  const arabic = page.locator('bdi', { hasText: SAMPLE_DEPARTMENT_ROWS[0]?.name.ar ?? '' }).first();
  await expect(arabic).toBeVisible();
});

test('admins see employee numbers in the list and in the Edit form', async ({ page }) => {
  await open(page, 'admin', '/admin/employees', EN_LIGHT);
  await expect(page.getByRole('row').nth(1)).toContainText('EMP-0001');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit employee' })).toContainText('EMP-0001');
});
