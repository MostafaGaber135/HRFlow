// Keyboard and feedback, against a mocked API: the skip link, where the focus goes after dialogs, the search that says
// it is searching, toasts on the free side of the page, deleting a comment, and a console without React's complaints.
import type { LeaveRequestDetail } from '@hrflow/shared';
import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { SAMPLE_EMPLOYEE_LIST } from '../visual/employee-fixtures';
import { requestDetail, sampleRequestId } from '../visual/leave-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;

async function open(page: Page, role: 'admin' | 'manager' | 'employee', path: string) {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, role);
  await page.goto(path);
}

test('BUG-J1 the first Tab stop skips to the content', async ({ page }) => {
  await open(page, 'admin', '/admin/employees');
  await page.getByRole('heading', { level: 1, name: 'Employees' }).last().waitFor();
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page).toHaveURL(/\/admin\/employees$/);
});

test('BUG-J2 the focus returns to what opened a drawer or a dialog', async ({ page }) => {
  await open(page, 'admin', '/admin/employees');
  const add = page.getByRole('button', { name: 'Add and invite employee' }).first();
  await add.click();
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  // Opened from a menu that is gone by then: back to the button of that menu.
  const actions = page.getByRole('button', { name: 'Actions' }).nth(1);
  await actions.click();
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(actions).toBeFocused();
  await actions.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Edit' }).press('Enter');
  await page.getByRole('dialog', { name: 'Edit employee' }).waitFor();
  await page.keyboard.press('Escape');
  await expect(actions).toBeFocused();
});

test('BUG-C5 Rename puts the focus in the name, and back on the button after Cancel', async ({
  page,
}) => {
  await open(page, 'admin', '/admin/settings');
  const rename = page.getByRole('button', { name: /^Rename/ }).first();
  await rename.click();
  const list = page.getByRole('list', { name: 'Departments' });
  await expect(list.getByRole('textbox', { name: 'Name in Arabic' })).toBeFocused();
  await list.getByRole('button', { name: 'Cancel' }).click();
  await expect(rename).toBeFocused();
});

test('BUG-J3 a slow search says it is searching', async ({ page }) => {
  await open(page, 'admin', '/admin/employees');
  await page.getByText('13 of 13').waitFor();
  let answer = () => {};
  const slow = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/employees?q=*', async (route) => {
    await slow;
    await route.fulfill({ json: { ...SAMPLE_EMPLOYEE_LIST, total: 1 } });
  });
  await page.getByRole('searchbox', { name: 'Search' }).fill('sara');
  const searching = page.getByRole('status').filter({ hasText: 'Searching…' });
  await expect(searching).toBeVisible();
  answer();
  await expect(searching).toHaveCount(0);
});

test('BUG-J4 a toast after switching to Arabic stays clear of the sidebar', async ({ page }) => {
  await open(page, 'employee', '/profile');
  await page.getByRole('button', { name: 'Save changes' }).waitFor();
  await page.getByRole('radio', { name: 'العربية' }).first().click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.locator('input[name=nameEn]').fill('Ahmed M. Ali');
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET' ? route.fallback() : route.fulfill({ status: 500 }),
  );
  await page.getByRole('button', { name: 'حفظ التغييرات' }).click();
  const toast = page.locator('[data-sonner-toast]').first();
  await expect(toast).toBeVisible();
  await expect
    .poll(async () => {
      const [box, main] = [await toast.boundingBox(), await page.locator('#main').boundingBox()];
      if (!box || !main) return 'missing';
      const end = main.x + main.width;
      // On the right, where Arabic starts, and inside the content.
      return box.x + box.width <= end && end - (box.x + box.width) < 60 ? 'clear' : 'covers';
    })
    .toBe('clear');
});

test('BUG-J6 the hire date stays on one line on a narrow desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1150, height: 900 });
  await open(page, 'admin', '/admin/employees');
  const cell = page.getByRole('row').nth(3).getByRole('cell').nth(4);
  await expect(cell).toHaveCSS('white-space', 'nowrap');
});

test('a comment is deleted by those who may, after a question', async ({ page }) => {
  const id = sampleRequestId('R-1052');
  const author = SAMPLE_EMPLOYEE_LIST.items[1];
  const base = requestDetail(id, 'manager', 'en');
  if (!author || !base) throw new Error('sample data is missing');
  let comments: LeaveRequestDetail['comments'] = ['Written by mistake', 'Stays'].map(
    (body, index) => ({
      id: `00000000-0000-4001-b000-00000000000${String(index)}`,
      author: { id: author.id, name: author.name },
      body,
      at: '2026-12-13T08:00:00.000Z',
      canDelete: index === 0,
    }),
  );
  const sent: string[] = [];
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'manager');
  await page.route(`**/api/leave/requests/${id}`, (route) =>
    route.fulfill({ json: { ...base, comments } }),
  );
  await page.route(`**/api/leave/requests/${id}/comments/*`, (route) => {
    sent.push(new URL(route.request().url()).pathname);
    comments = comments.slice(1);
    return route.fulfill({ json: { ...base, comments } });
  });
  await page.goto(`/approvals/${id}`);
  await expect(page.getByRole('button', { name: 'Delete comment' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Delete comment' }).click();
  expect(sent).toEqual([]);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Comment deleted')).toBeVisible();
  await expect(page.getByText('Written by mistake')).toHaveCount(0);
  await expect(page.getByText('Stays')).toBeVisible();
  expect(sent).toEqual([`/api/leave/requests/${id}/comments/00000000-0000-4001-b000-000000000000`]);
});

/** React's own complaints, which it writes as errors. */
function reactErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error' && /same key|called use\(\)/.test(message.text()))
      errors.push(message.text().slice(0, 200));
  });
  return errors;
}

test('BUG-C3 no repeated keys in the edit drawer, no warning on the way to sign-in', async ({
  page,
  browser,
}) => {
  const errors = reactErrors(page);
  await open(page, 'admin', '/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await page.getByRole('dialog', { name: 'Edit employee' }).waitFor();
  expect(errors).toEqual([]);
  const visitor = await browser.newPage();
  const visitorErrors = reactErrors(visitor);
  await prepareApp(visitor, EN_LIGHT);
  await mockApi(visitor);
  await visitor.goto('/profile');
  await visitor.locator('input[name=password]').waitFor();
  expect(visitorErrors).toEqual([]);
  await visitor.close();
});
