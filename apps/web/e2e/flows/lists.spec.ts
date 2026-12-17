// The app's lists against a mocked API: they open 6px below their field at its width and upwards when there is no
// room below, a searchable list works from the keyboard, and an empty department list offers "Create department".
import { expect, test, type Page } from '@playwright/test';
import { SAMPLE_FORM_OPTIONS } from '../visual/employee-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { listField } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const NEW_DEPARTMENT = {
  id: '00000000-0000-4000-8000-0000000000d1',
  name: { ar: 'الجودة', en: 'Quality' },
};

async function openAddDrawer(page: Page) {
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  return page.getByRole('dialog', { name: 'Add and invite employee' });
}

/** The field's box is read before opening: an open list hides the rest of the page from the accessibility tree. */
async function opened(page: Page, name: string) {
  const field = await listField(page, name).boundingBox();
  await listField(page, name).click();
  const list = await page.getByRole('listbox').boundingBox();
  if (!field || !list) throw new Error('list not on screen');
  return { field, list };
}

test('a list opens 6px below its field, as wide, and upwards when there is no room below', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/employees');
  const below = await opened(page, 'Status');
  expect(below.list.y - (below.field.y + below.field.height)).toBeCloseTo(6, 0);
  expect(below.list.width).toBeCloseTo(below.field.width, 0);
  await page.keyboard.press('Escape');

  await page.setViewportSize({
    width: 1280,
    height: Math.round(below.field.y + below.field.height + 40),
  });
  const above = await opened(page, 'Status');
  expect(above.field.y - (above.list.y + above.list.height)).toBeCloseTo(6, 0);
});

test('the searchable department list works from the keyboard', async ({ page }) => {
  await mockApi(page, 'admin');
  await prepareApp(page, EN_LIGHT);
  const drawer = await openAddDrawer(page);
  const department = listField(drawer, 'Department');
  await department.focus();
  await page.keyboard.press('Enter');
  const search = page.getByRole('combobox', { name: 'Search departments' });
  await expect(search).toBeFocused();
  await search.fill('مبيع');
  await expect(page.getByRole('option')).toHaveText(['Sales']);
  await search.fill('');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(department).toBeFocused();
  // The first row is "No department", so two steps down is the second department.
  await expect(department).toHaveText(SAMPLE_FORM_OPTIONS.departments[1]?.name.en ?? '');
  await department.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(drawer).toBeVisible();
});

test('an empty department list offers "Create department", and the new one is picked', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  let departments: typeof SAMPLE_FORM_OPTIONS.departments = [];
  await page.route('**/api/employees/form-options', (route) =>
    route.fulfill({ json: { ...SAMPLE_FORM_OPTIONS, departments } }),
  );
  const created: unknown[] = [];
  await page.route('**/api/departments', (route) => {
    created.push(route.request().postDataJSON());
    departments = [NEW_DEPARTMENT];
    return route.fulfill({ status: 201, json: NEW_DEPARTMENT });
  });
  await prepareApp(page, EN_LIGHT);
  const drawer = await openAddDrawer(page);
  await listField(drawer, 'Department').click();
  await expect(page.getByRole('status').filter({ hasText: 'No departments yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Create department' }).click();
  await page.getByRole('textbox', { name: 'Name in Arabic' }).fill('الجودة');
  await page.getByRole('textbox', { name: 'Name in English' }).fill('Quality');
  await page.getByRole('button', { name: 'Create department' }).click();
  await expect(page.getByText('Department created')).toBeVisible();
  expect(created).toEqual([{ nameAr: 'الجودة', nameEn: 'Quality' }]);
  await page.keyboard.press('Escape');
  await expect(listField(drawer, 'Department')).toHaveText('Quality');
});
