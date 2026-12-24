// Employees screen against a mocked API: the list and its filters, adding with validation, editing, and
// deactivating only after the confirmation dialog. A manager (pp.view only) is kept off the screen.
import type { EmployeeInput, EmployeeRow } from '@hrflow/shared';
import { expect, test, type Page } from '@playwright/test';
import {
  SAMPLE_EMPLOYEE_LIST,
  SAMPLE_FORM_OPTIONS,
  SAMPLE_LEAVE_ACCOUNT,
} from '../visual/employee-fixtures';
import { mockApi, sessionUserId } from '../visual/screen-fixtures';
import { listField, pick } from './pick';

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

const first = SAMPLE_EMPLOYEE_LIST.items[0] as EmployeeRow;

async function recordWrites(page: Page): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) => url.pathname.startsWith('/api/employees'),
    async (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fallback();
      const path = new URL(request.url()).pathname;
      sent.push({ method: request.method(), path, body: request.postDataJSON() as unknown });
      const status = path.endsWith('/deactivate') ? 'inactive' : 'active';
      return route.fulfill({
        status: request.method() === 'POST' && path === '/api/employees' ? 201 : 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...first, status }),
      });
    },
  );
  return sent;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('hrflow.locale', 'en');
  });
});

test('a manager (view only) cannot open the employees screen', async ({ page }) => {
  await mockApi(page, 'manager');
  await page.goto('/admin/employees');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
});

test('the list shows every person with the "N of M" footer and filters through the API', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  const listRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/employees')
      listRequests.push(new URL(request.url()).search);
  });
  await page.goto('/admin/employees');
  await expect(page.getByRole('row')).toHaveCount(SAMPLE_EMPLOYEE_LIST.items.length + 1);
  await expect(page.getByText('13 of 13')).toBeVisible();
  await pick(page, listField(page, 'Status'), 'Inactive');
  await page.getByRole('searchbox', { name: 'Search' }).fill('hossam');
  await expect.poll(() => listRequests.at(-1)).toBe('?q=hossam&status=inactive');
});

test('opening the drawer before departments and roles have loaded still adds the person', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  const sent = await recordWrites(page);
  let finishLoading = () => {};
  const loaded = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  await page.route('**/api/employees/form-options', async (route) => {
    await loaded;
    return route.fulfill({ json: SAMPLE_FORM_OPTIONS });
  });
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await expect(drawer.getByRole('button', { name: 'Add and send invite' })).toBeDisabled();
  finishLoading();
  await drawer.getByRole('textbox', { name: 'Full name (Arabic)' }).fill('منى إبراهيم');
  await drawer.getByRole('textbox', { name: 'Email' }).fill('mona.new@nile-tech.example');
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect.poll(() => sent.length).toBe(1);
  const employeeRole = SAMPLE_FORM_OPTIONS.roles.find((role) => role.key === 'employee');
  expect(sent[0]?.body).toMatchObject({ roleId: employeeRole?.id });
});

test('adding validates the drawer, then sends the form and confirms', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  await drawer.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(drawer.getByText('Enter a name')).toBeVisible();
  await expect(drawer.getByText('Enter a valid email address')).toBeVisible();
  expect(sent).toEqual([]);

  await drawer.getByRole('textbox', { name: 'Full name (Arabic)' }).fill('منى إبراهيم');
  await drawer.getByRole('textbox', { name: 'Email' }).fill('mona.new@nile-tech.example');
  await listField(drawer, 'Department').click();
  await page.getByRole('combobox', { name: 'Search departments' }).fill('sal');
  await page.getByRole('combobox', { name: 'Search departments' }).press('Enter');
  await expect(listField(drawer, 'Department')).toHaveText('Sales');
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect(page.getByText('Employee added')).toBeVisible();
  await expect(drawer).toHaveCount(0);
  const body = sent[0]?.body as EmployeeInput;
  expect(sent[0]?.method).toBe('POST');
  expect(body).toMatchObject({
    nameAr: 'منى إبراهيم',
    email: 'mona.new@nile-tech.example',
    departmentId: SAMPLE_FORM_OPTIONS.departments[1]?.id,
    roleId: SAMPLE_FORM_OPTIONS.roles.find((role) => role.key === 'employee')?.id,
    active: true,
  });
});

test('BUG-C7 the line manager can be searched, chosen and cleared, and the current one is shown', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit employee' });
  const field = listField(drawer, 'Line manager');
  await expect(field).toHaveText(first.manager?.name.en ?? 'No line manager');
  await field.click();
  await expect(page.getByRole('option', { name: first.name.en })).toHaveCount(0);
  const chosen = SAMPLE_FORM_OPTIONS.managers.find(
    ({ id }) => id !== first.id && id !== first.manager?.id,
  );
  await page.getByRole('combobox', { name: 'Search people' }).fill(chosen?.name.ar ?? '');
  await page.getByRole('combobox', { name: 'Search people' }).press('Enter');
  await expect(field).toHaveText(chosen?.name.en ?? '');
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]?.body).toMatchObject({ managerId: chosen?.id });
});

test('editing saves the changed row', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit employee' });
  await expect(drawer.getByRole('textbox', { name: 'Full name (English)' })).toHaveValue(
    first.name.en,
  );
  await drawer.getByRole('textbox', { name: 'Mobile' }).fill('+20 100 000 0004');
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  expect(sent).toEqual([
    {
      method: 'PATCH',
      path: `/api/employees/${first.id}`,
      body: expect.objectContaining({ phone: '+201000000004' }),
    },
  ]);
});

/** Records the drawer's leave-rule writes and answers them as the API would. */
async function recordLeaveDetails(page: Page): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) => /\/api\/employees\/[^/]+\/(sensitive|leave-account\/adjustments)$/.test(url.pathname),
    async (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fallback();
      const path = new URL(request.url()).pathname;
      const body = request.postDataJSON() as Record<string, unknown>;
      sent.push({ method: request.method(), path, body });
      const adjustment = { id: crypto.randomUUID(), by: null, at: new Date().toISOString() };
      const reply = path.endsWith('/sensitive')
        ? body
        : { ...SAMPLE_LEAVE_ACCOUNT, available: 14, adjustments: [{ ...adjustment, ...body }] };
      return route.fulfill({ json: reply });
    },
  );
  return sent;
}

async function openEditDrawer(page: Page) {
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  return page.getByRole('dialog', { name: 'Edit employee' });
}

test('HR records the details behind the leave rules, audited by field only', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordLeaveDetails(page);
  const drawer = await openEditDrawer(page);
  await expect(drawer.getByText(/only people allowed to see these details/)).toBeVisible();
  await pick(page, listField(drawer, 'Disability'), 'Yes');
  await drawer.getByRole('button', { name: 'Save details' }).click();
  await expect(page.getByText('Details saved')).toBeVisible();
  expect(sent).toEqual([
    {
      method: 'PUT',
      path: `/api/employees/${first.id}/sensitive`,
      body: {
        birthDate: null,
        gender: null,
        disability: true,
        hardship: null,
        priorServiceMonths: null,
      },
    },
  ]);
});

test('HR adjusts the annual leave account with a reason', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordLeaveDetails(page);
  const drawer = await openEditDrawer(page);
  await expect(drawer.getByText('Days available now: 11')).toBeVisible();
  await drawer.getByRole('spinbutton', { name: 'Days' }).fill('3');
  await drawer.getByRole('textbox', { name: 'Reason' }).fill('Owed from the old system');
  await drawer.getByRole('button', { name: 'Add adjustment' }).click();
  await expect(drawer.getByText('Days available now: 14')).toBeVisible();
  await expect(drawer.getByText('Owed from the old system')).toBeVisible();
  expect(sent).toEqual([
    {
      method: 'POST',
      path: `/api/employees/${first.id}/leave-account/adjustments`,
      body: { year: 2026, days: 3, reason: 'Owed from the old system' },
    },
  ]);
});

test('your own record has no leave-rule details to change', async ({ page }) => {
  await mockApi(page, 'admin');
  const self = { ...first, id: sessionUserId('admin') };
  await page.route('/api/employees', (route) =>
    route.fulfill({ json: { ...SAMPLE_EMPLOYEE_LIST, items: [self] } }),
  );
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  const drawer = page.getByRole('dialog', { name: 'Edit employee' });
  await expect(drawer.getByRole('textbox', { name: 'Full name (English)' })).toBeVisible();
  await expect(drawer.getByText('Details for leave rules')).toHaveCount(0);
  await expect(drawer.getByText('Annual leave account')).toHaveCount(0);
});

test('deactivating asks first and only then calls the API', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText(`Deactivate account ${first.name.en}?`);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  expect(sent).toEqual([]);
  await page.getByRole('button', { name: 'Actions' }).first().click();
  await page.getByRole('menuitem', { name: 'Deactivate' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Account deactivated')).toBeVisible();
  expect(sent.map((entry) => entry.path)).toEqual([`/api/employees/${first.id}/deactivate`]);
});

test('your own row offers no Deactivate, and the drawer locks your role and active switch', async ({
  page,
}) => {
  await mockApi(page, 'admin');
  // The signed-in admin (Hoda Fathy) appears in the list under the session's user id.
  const self = SAMPLE_EMPLOYEE_LIST.items.find(
    (row) => row.name.en === 'Hoda Fathy',
  ) as EmployeeRow;
  const items = SAMPLE_EMPLOYEE_LIST.items.map((row) =>
    row === self ? { ...row, id: sessionUserId('admin') } : row,
  );
  await page.route('/api/employees', (route) =>
    route.fulfill({ json: { ...SAMPLE_EMPLOYEE_LIST, items } }),
  );
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');

  const ownRow = page.getByRole('row').filter({ hasText: 'Hoda Fathy' });
  await ownRow.getByRole('button', { name: 'Actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Deactivate' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Edit' }).click();

  const drawer = page.getByRole('dialog', { name: 'Edit employee' });
  await expect(listField(drawer, 'Role')).toBeDisabled();
  await expect(drawer.getByText('You can’t change your own role')).toBeVisible();
  await expect(drawer.getByRole('switch')).toBeDisabled();
  // 9d-B0: your own address changes on the profile page only.
  await expect(drawer.getByRole('textbox', { name: 'Email' })).toHaveAttribute('readonly', '');
  await expect(drawer.getByRole('link', { name: 'Change it on my profile' })).toHaveAttribute(
    'href',
    '/profile',
  );
  await drawer.getByRole('textbox', { name: 'Mobile' }).fill('+20 100 000 0002');
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Changes saved')).toBeVisible();
  expect(sent[0]?.body).toMatchObject({ roleId: self.role.id, active: true });

  // Another person's row still offers Deactivate.
  await page
    .getByRole('row')
    .filter({ hasText: first.name.en })
    .getByRole('button', { name: 'Actions' })
    .click();
  await expect(page.getByRole('menuitem', { name: 'Deactivate' })).toBeVisible();
});

/** The list with the last person still invited (link valid) and the one before with an expired invite. */
async function withInvites(page: Page): Promise<{ invited: EmployeeRow; expired: EmployeeRow }> {
  const items = SAMPLE_EMPLOYEE_LIST.items.slice(0, 4);
  const invited = { ...(items[2] as EmployeeRow), status: 'invited' as const };
  invited.inviteExpiresAt = '2099-12-20T09:00:00.000Z';
  const expired = { ...(items[3] as EmployeeRow), status: 'invited' as const };
  expired.inviteExpiresAt = '2020-01-01T09:00:00.000Z';
  const list = {
    items: [items[0], items[1], invited, expired],
    total: 4,
    companyTotal: 4,
    viewerIsOwner: false,
  };
  await page.route('**/api/employees', (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: list }) : route.fallback(),
  );
  return { invited, expired };
}

test('an invited person shows as invited, with until when the invite works', async ({ page }) => {
  await mockApi(page, 'admin');
  const { invited, expired } = await withInvites(page);
  await page.goto('/admin/employees');
  const row = page.getByRole('row', { name: new RegExp(invited.name.en) });
  await expect(row.getByText('Invited', { exact: true })).toBeVisible();
  await expect(row.getByText('Invite expires 20 Dec 2099')).toBeVisible();
  const late = page.getByRole('row', { name: new RegExp(expired.name.en) });
  await expect(late.getByText('Invite expired')).toBeVisible();
  await expect(
    page.getByRole('row', { name: new RegExp(first.name.en) }).getByText('Active'),
  ).toBeVisible();
});

test('resends or cancels an invite from the row menu', async ({ page }) => {
  await mockApi(page, 'admin');
  const { invited } = await withInvites(page);
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');
  const row = page.getByRole('row', { name: new RegExp(invited.name.en) });
  await row.getByRole('button', { name: 'Actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Reset password' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Resend invite' }).click();
  await expect(
    page.getByText('A new invite was sent. The old link no longer works.'),
  ).toBeVisible();
  await row.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel invite' }).click();
  const dialog = page.getByRole('alertdialog', {
    name: `Cancel the invite for ${invited.name.en}?`,
  });
  await dialog.getByRole('button', { name: 'Keep invite' }).click();
  expect(sent.map(({ method }) => method)).toEqual(['POST']);
  await row.getByRole('button', { name: 'Actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel invite' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel invite' }).click();
  await expect(page.getByText('Invite cancelled')).toBeVisible();
  const path = `/api/employees/${invited.id}/invite`;
  expect(sent).toEqual([
    { method: 'POST', path, body: null },
    { method: 'DELETE', path, body: null },
  ]);
});

test('filters by the invited status', async ({ page }) => {
  await mockApi(page, 'admin');
  const asked: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/employees?')) asked.push(new URL(request.url()).search);
  });
  await page.goto('/admin/employees');
  await pick(page, listField(page, 'Status'), 'Invited');
  await expect.poll(() => asked).toContain('?status=invited');
});

test('hints, without blocking, when the Arabic name has no Arabic letters', async ({ page }) => {
  await mockApi(page, 'admin');
  const sent = await recordWrites(page);
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  const drawer = page.getByRole('dialog', { name: 'Add and invite employee' });
  const nameAr = drawer.getByRole('textbox', { name: 'Full name (Arabic)' });
  const hint = "This name has no Arabic letters. Check that it's written in Arabic.";
  await nameAr.fill('Omar Farouk');
  await expect(drawer.getByText(hint)).toBeVisible();
  await expect(nameAr).toHaveAccessibleDescription(hint);
  await expect(nameAr).not.toHaveAttribute('aria-invalid', 'true');
  await nameAr.fill('عمر فاروق');
  await expect(drawer.getByText(hint)).toHaveCount(0);
  await nameAr.fill('Omar Farouk');
  await drawer.getByRole('textbox', { name: 'Email' }).fill('omar.farouk@nile-tech.example');
  await drawer.getByRole('button', { name: 'Add and send invite' }).click();
  await expect.poll(() => sent.length).toBe(1);
});
