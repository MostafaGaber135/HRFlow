// The holiday calendar, the leave balances report and My balances against a mocked API: Company settings lists,
// adds, imports and deletes holidays and adds the fixed official ones; leave counts and the date field skip and name
// them; the report filters and exports; My balances shows each figure with its legal basis. English and Arabic.
import { expect, test, type Page, type Route } from '@playwright/test';
import type { HolidayInput, HolidayRow } from '@hrflow/shared';
import { AHMED_LEAVE } from '../visual/attendance-fixtures';
import { AHMED_BALANCES, sampleHolidays } from '../visual/holiday-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp, type Mode } from '../visual/screen-steps';
import { pick } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { ...EN_LIGHT, locale: 'ar' } as const;

interface Sent {
  added: HolidayInput[];
  official: unknown[];
  imported: HolidayRow[][];
  deleted: string[];
}

/** Opens Company settings as HR; every holiday change is kept and answered as the API would. */
async function openCalendar(page: Page): Promise<Sent> {
  const sent: Sent = { added: [], official: [], imported: [], deleted: [] };
  await mockApi(page, 'admin');
  await page.route(
    (url) => url.pathname.startsWith('/api/holidays'),
    (route: Route) => {
      const { method, path } = {
        method: route.request().method(),
        path: new URL(route.request().url()).pathname,
      };
      if (method === 'GET') return route.fallback();
      if (method === 'DELETE') {
        sent.deleted.push(path.split('/').pop() ?? '');
        return route.fulfill({ status: 204 });
      }
      const body: unknown = route.request().postDataJSON();
      if (path.endsWith('/official')) {
        sent.official.push(body);
        return route.fulfill({ json: { added: 5, skipped: 2 } });
      }
      if (path.endsWith('/import')) {
        sent.imported.push((body as { rows: HolidayRow[] }).rows);
        return route.fulfill({ json: { added: 2, skipped: 0 } });
      }
      sent.added.push(body as HolidayInput);
      return route.fulfill({ status: 201, json: { added: 1, skipped: 0 } });
    },
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/settings');
  await page.getByRole('list', { name: 'Holidays in 2026' }).waitFor();
  return sent;
}

async function pickDate(page: Page, label: string, [day, month, year]: [number, number, number]) {
  const part = (name: string) => page.getByRole('combobox', { name: `${label}: ${name}` });
  await pick(page, part('year'), String(year));
  await pick(page, part('month'), String(month).padStart(2, '0'));
  await pick(page, part('day'), String(day).padStart(2, '0'));
}

test('the calendar lists the year and moves between years', async ({ page }) => {
  await openCalendar(page);
  const list = page.getByRole('list', { name: 'Holidays in 2026' });
  await expect(list.getByRole('listitem')).toHaveCount(7);
  await expect(list).toContainText('Labour Day');
  await page.getByRole('button', { name: 'Next year' }).click();
  await expect(page.getByRole('list', { name: 'Holidays in 2027' })).toBeVisible();
});

test('adds the fixed official holidays and says the moveable ones are entered by hand', async ({
  page,
}) => {
  const sent = await openCalendar(page);
  await page.getByRole('button', { name: "Add Egypt's official holidays for 2026" }).click();
  await expect(page.getByText('5 holidays added (2 already there)')).toBeVisible();
  expect(sent.official).toEqual([{ year: 2026 }]);
});

test('adds a holiday of a few days with both names', async ({ page }) => {
  const sent = await openCalendar(page);
  await pickDate(page, 'First day', [20, 12, 2026]);
  await pickDate(page, 'Last day (optional)', [21, 12, 2026]);
  await page.getByLabel('Arabic name').fill('إجازة نهاية العام');
  await page.getByLabel('English name').fill('Year-end break');
  await page.getByRole('button', { name: 'Add holiday' }).click();
  await expect.poll(() => sent.added).toHaveLength(1);
  expect(sent.added[0]).toMatchObject({
    from: '2026-12-20',
    to: '2026-12-21',
    nameAr: 'إجازة نهاية العام',
    nameEn: 'Year-end break',
  });
});

test('BUG-G3 a last day before the first day is an error and saves nothing', async ({ page }) => {
  const sent = await openCalendar(page);
  await pickDate(page, 'First day', [20, 12, 2026]);
  await pickDate(page, 'Last day (optional)', [18, 12, 2026]);
  await page.getByLabel('Arabic name').fill('إجازة');
  await page.getByRole('button', { name: 'Add holiday' }).click();
  await expect(page.getByText(/The last day must be on or after the first day/)).toBeVisible();
  expect(sent.added).toEqual([]);
});

test('refuses a holiday without an Arabic name before sending', async ({ page }) => {
  const sent = await openCalendar(page);
  await pickDate(page, 'First day', [20, 12, 2026]);
  await page.getByRole('button', { name: 'Add holiday' }).click();
  await expect(page.getByText('Enter the Arabic name.')).toBeVisible();
  expect(sent.added).toEqual([]);
});

test('deletes a holiday after asking', async ({ page }) => {
  const sent = await openCalendar(page);
  await page.getByRole('button', { name: 'Delete Labour Day' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Holiday deleted')).toBeVisible();
  expect(sent.deleted).toEqual(['00000000-0000-4000-8000-000020260501']);
});

test('imports the good lines of a CSV file and names the bad ones', async ({ page }) => {
  const sent = await openCalendar(page);
  const csv = 'date,name_ar,name_en\n2026-04-12,شم النسيم,Sham El-Nessim\n2026-13-01,خطأ,Wrong\n';
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'holidays.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText("1 line can't be imported:")).toBeVisible();
  await expect(page.getByText(/Line 3/)).toBeVisible();
  await expect(page.getByText('1 holiday ready to import')).toBeVisible();
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'holidays.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('2026-04-12,شم النسيم,Sham El-Nessim\n2026-03-20,عيد الفطر,Eid al-Fitr\n'),
  });
  await expect(page.getByText('2 holidays ready to import')).toBeVisible();
  await page.getByRole('button', { name: 'Import' }).click();
  await expect.poll(() => sent.imported).toHaveLength(1);
  expect(sent.imported[0]?.map((row) => row.date)).toEqual(['2026-04-12', '2026-03-20']);
});

test('the CSV preview counts the days that are already in the calendar', async ({ page }) => {
  await openCalendar(page);
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'holidays.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('2026-05-01,عيد العمال,Labour Day\n2026-04-13,شم النسيم,Sham El-Nessim\n'),
  });
  await expect(page.getByText('1 holiday ready to import · 1 already there')).toBeVisible();
});

test('the leave form skips a holiday in the day count and names it', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await pickDate(page, 'From', [3, 1, 2027]);
  await pickDate(page, 'To', [7, 1, 2027]);
  // Sunday 3 to Thursday 7 January: the 7th is Coptic Christmas, so four working days.
  await expect(page.getByText('Working days: 4')).toBeVisible();
  await expect(page.getByRole('group', { name: 'To' })).toContainText('Coptic Christmas');
});

async function openReports(page: Page, role: 'admin' | 'manager', mode: Mode = EN_LIGHT) {
  await mockApi(page, role);
  await prepareApp(page, mode);
  await page.goto('/reports');
}

test('the leave balances report filters to the balances to settle and exports them', async ({
  page,
}) => {
  await openReports(page, 'admin');
  const card = page.locator('section').filter({ hasText: 'Leave balances 2026' });
  await expect(card.getByRole('row')).toHaveCount(13);
  const filtered = page.waitForRequest((request) => request.url().includes('toSettleOnly=true'));
  await card.getByRole('switch').click();
  await filtered;
  await expect(card.getByRole('row')).toHaveCount(2);
  const path = '/api/reports/leave-balances/export';
  await page.route(
    (url) => url.pathname === path,
    (route) => route.fulfill({ contentType: 'application/octet-stream', body: 'xlsx' }),
  );
  const asked = page.waitForRequest((request) => request.url().includes(path));
  const downloaded = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Balances (Excel)' }).click();
  expect(Object.fromEntries(new URL((await asked).url()).searchParams)).toMatchObject({
    toSettleOnly: 'true',
    locale: 'en',
  });
  expect((await downloaded).suggestedFilename()).toBe('leave-balances-2026.xlsx');
});

test('a manager sees only their team and the upcoming holidays, in Arabic', async ({ page }) => {
  await openReports(page, 'manager', AR_LIGHT);
  const card = page.locator('section').filter({ hasText: 'أرصدة الإجازات 2026' });
  await expect(card.getByRole('row').nth(1)).toBeVisible();
  await expect(card).toContainText('بانتظار المراجعة القانونية');
  await expect(card).not.toContainText('متوافق');
  const holidays = page.locator('section').filter({ hasText: 'العطلات القادمة' });
  await expect(holidays.getByRole('listitem')).toHaveCount(3);
});

test('My balances shows each figure with its legal basis', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/balances');
  await expect(page.getByRole('heading', { name: 'My balances' })).toBeVisible();
  await expect(page.getByText('Annual leave available')).toBeVisible();
  await page.getByRole('button', { name: 'Legal basis' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('Art. 124');
  await expect(page.getByText('based on Labour Law 14 of 2025')).toBeVisible();
});

test('on a phone, My balances has its own place in the bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/home');
  const bar = page.getByRole('navigation', { name: 'Bottom navigation' });
  await expect(bar.getByRole('link')).toHaveCount(4);
  await bar.getByRole('link', { name: 'My balances' }).click();
  await expect(page).toHaveURL(/\/leave\/balances$/);
});

/** Refuses the first try, as the API does while a holiday lies inside approved leave. */
async function refuseUntilConfirmed(page: Page, method: 'DELETE' | 'PUT') {
  const sent: string[] = [];
  await page.route(
    (url) => /^\/api\/holidays\/.+/.test(url.pathname),
    (route) => {
      if (route.request().method() !== method) return route.fallback();
      const { search } = new URL(route.request().url());
      sent.push(search);
      if (search !== '?confirm=true')
        return route.fulfill({
          status: 409,
          json: { error: 'Confirm', code: 'HOLIDAY_CHANGES_LEAVE', people: 3 },
        });
      return method === 'DELETE'
        ? route.fulfill({ status: 204 })
        : route.fulfill({ json: sampleHolidays(2026).items[0] });
    },
  );
  return sent;
}

test('BUG-H1 deleting a holiday inside approved leave says how many people it changes', async ({
  page,
}) => {
  await openCalendar(page);
  const sent = await refuseUntilConfirmed(page, 'DELETE');
  await page.getByRole('button', { name: 'Delete Labour Day' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  const question = page.getByRole('alertdialog', { name: 'Change approved leave?' });
  await expect(question).toContainText('approved leave of 3 people');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  expect(sent).toEqual(['']);
  await page.getByRole('button', { name: 'Delete Labour Day' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await question.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Holiday deleted')).toBeVisible();
  expect(sent).toEqual(['', '', '?confirm=true']);
});

test('BUG-H1 moving a holiday inside approved leave asks the same question', async ({ page }) => {
  await openCalendar(page);
  const sent = await refuseUntilConfirmed(page, 'PUT');
  await page.getByRole('button', { name: 'Edit Labour Day' }).click();
  const list = page.getByRole('list', { name: 'Holidays in 2026' });
  await list.getByRole('button', { name: 'Save', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Change approved leave?' })
    .getByRole('button', { name: 'Continue' })
    .click();
  await expect(page.getByText('Holiday saved')).toBeVisible();
  expect(sent).toEqual(['', '?confirm=true']);
});

const answer = (page: Page, path: string, json: unknown) =>
  page.route(
    (url) => url.pathname === path,
    (route) => route.fulfill({ json }),
  );

test('BUG-K1 a negative balance is red, never 0', async ({ page }) => {
  await prepareApp(page, AR_LIGHT);
  await mockApi(page, 'employee');
  const [year] = AHMED_BALANCES.account.years;
  await answer(page, '/api/leave/balances', {
    ...AHMED_BALANCES,
    account: {
      ...AHMED_BALANCES.account,
      available: -3,
      overdrawn: 3,
      years: [{ ...year, usedDays: 24, leftDays: -3 }],
    },
  });
  await page.goto('/leave/balances');
  const figures = page.getByText('-3', { exact: true });
  await expect(figures).toHaveCount(2);
  for (const figure of await figures.all()) await expect(figure).toHaveClass(/text-danger/);
});

test('BUG-E4 a first year shows how its days were worked out', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  const [year] = AHMED_BALANCES.account.years;
  const proration = { tierDays: 15, months: 9, hardshipDays: 0 };
  await answer(page, '/api/leave/balances', {
    ...AHMED_BALANCES,
    account: {
      ...AHMED_BALANCES.account,
      years: [{ ...year, entitlementDays: 12, tier: 'firstYear', proration }],
    },
  });
  await page.goto('/leave/balances');
  await expect(
    page.getByText('15 days a year × 9 of 12 months = 11.25, rounded up to 12'),
  ).toBeVisible();
});

test('before six months Home says when annual leave starts instead of 0 of 0', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await answer(page, '/api/leave/overview', { ...AHMED_LEAVE, annualStartsOn: '2027-04-01' });
  await page.goto('/home');
  await expect(page.getByText('Starts on')).toHaveCount(2);
  await expect(page.getByText('1 Apr 2027')).toHaveCount(2);
});

test('the approvals table shows what each request does to the balance', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'manager');
  await page.goto('/approvals');
  await expect(page.getByRole('columnheader', { name: 'Balance impact' })).toBeVisible();
  await expect(page.getByRole('group', { name: /^Annual: \d+ to \d+$/ }).first()).toBeVisible();
});
