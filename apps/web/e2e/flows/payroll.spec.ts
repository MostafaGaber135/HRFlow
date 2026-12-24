// Payroll as the owner works through it: start a month, decide its days, add what the accountant says, approve and
// lock it; the salaries behind it; and who never sees any of it.
import { expect, test, type Page } from '@playwright/test';
import type { PayrollRun } from '@hrflow/shared';
import { AHMED_PAY, APPROVED_RUN_ID, DRAFT_RUN, DRAFT_RUN_ID } from '../visual/payroll-fixtures';
import { mockApi, type MockScenario } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { listField, pick, pickDate } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const DRAFT_PATH = `/admin/payroll/${DRAFT_RUN_ID}`;
const AHMED_ID = DRAFT_RUN.payslips[0]?.userId ?? '';

interface Sent {
  method: string;
  path: string;
  body: unknown;
}

async function asOwner(page: Page, path: string, scenario: MockScenario = {}) {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'admin', { payroll: true, ...scenario });
  await page.goto(path);
}

/** Records every change sent to payroll and answers it with `reply`; reading goes to the usual sample data. */
async function catchChanges(page: Page, reply: unknown): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route(
    (url) => url.pathname.startsWith('/api/payroll/'),
    (route) => {
      const request = route.request();
      if (request.method() === 'GET') return route.fallback();
      const path = new URL(request.url()).pathname.replace('/api/payroll/', '');
      sent.push({ method: request.method(), path, body: request.postDataJSON() as unknown });
      return route.fulfill({ json: reply });
    },
  );
  return sent;
}

/** The December run in another state than the sample draft. */
async function showRun(page: Page, change: Partial<PayrollRun>) {
  await page.route(
    (url) => url.pathname === `/api/payroll/runs/${DRAFT_RUN_ID}`,
    (route) => route.fulfill({ json: { ...DRAFT_RUN, ...change } }),
  );
}

/** Ahmed's days without anything left to decide. */
const DECIDED = DRAFT_RUN.payslips.map((payslip) => ({
  ...payslip,
  snapshot: {
    ...payslip.snapshot,
    days: payslip.snapshot.days.filter(({ outcome }) => outcome !== 'undecided'),
  },
}));

test('the owner starts a month from the ones that are open', async ({ page }) => {
  await asOwner(page, '/admin/payroll');
  const sent = await catchChanges(page, DRAFT_RUN);
  await expect(page.getByRole('link', { name: 'November 2026' })).toBeVisible();
  await pick(page, listField(page, 'Month'), 'October 2026');
  await page.getByRole('button', { name: 'Start payroll' }).click();
  await expect(page).toHaveURL(new RegExp(DRAFT_PATH));
  expect(sent).toEqual([{ method: 'POST', path: 'runs', body: { month: '2026-10' } }]);
});

test('a day still to decide blocks the review, and "Don\'t deduct" needs a reason', async ({
  page,
}) => {
  await asOwner(page, DRAFT_PATH);
  const sent = await catchChanges(page, DRAFT_RUN);
  await expect(page.getByRole('button', { name: 'Send to review' })).toBeDisabled();
  await page.getByRole('tab', { name: 'Deducted days' }).click();
  await expect(page.getByText('Deducted days: 1 day')).toBeVisible();
  await expect(page.getByText('Leave request waiting, sent late · R-1052')).toBeVisible();

  await page.getByRole('button', { name: 'Deduct: 14 Dec 2026', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  await page.getByRole('button', { name: "Don't deduct: 7 Dec 2026" }).click();
  await page.getByRole('button', { name: "Don't deduct", exact: true }).click();
  await expect(page.getByText('Write a reason of at least 3 letters')).toBeVisible();
  expect(sent).toHaveLength(1);
  await page.getByLabel('Why is this day not deducted?').fill('Forgot to check in');
  await page.getByRole('button', { name: "Don't deduct", exact: true }).click();
  await expect.poll(() => sent.length).toBe(2);
  const days = `runs/${DRAFT_RUN_ID}/days`;
  expect(sent).toEqual([
    {
      ...{ method: 'PUT', path: days },
      body: { userId: AHMED_ID, date: '2026-12-14', choice: 'deduct' },
    },
    {
      ...{ method: 'PUT', path: days },
      body: {
        ...{ userId: AHMED_ID, date: '2026-12-07', choice: 'waive' },
        reason: 'Forgot to check in',
      },
    },
  ]);
});

test('a kept day (asked for in time, still waiting) has nothing to choose', async ({ page }) => {
  await asOwner(page, DRAFT_PATH);
  await page.getByRole('tab', { name: 'Deducted days' }).click();
  await expect(page.getByText('Not deducted, still waiting')).toBeVisible();
  await expect(page.getByRole('button', { name: /21 Dec 2026/ })).toHaveCount(0);
});

test('tax and insurance are typed in, labelled for the accountant; an adjustment needs a reason', async ({
  page,
}) => {
  await asOwner(page, DRAFT_PATH);
  const sent = await catchChanges(page, DRAFT_RUN);
  await page.getByRole('button', { name: 'Ahmed Mohamed' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('14,000.00 EGP ÷ 30 × 1')).toBeVisible();
  await expect(drawer.getByText(/enter after review with your accountant/i)).toHaveCount(2);
  await drawer.getByLabel('Tax', { exact: true }).fill('850.5');
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    ...{ method: 'PUT', path: `runs/${DRAFT_RUN_ID}/manual` },
    body: { userId: AHMED_ID, taxPiasters: 85_050, insurancePiasters: null },
  });

  await pick(page, listField(drawer, 'Type'), 'Take off the pay');
  await drawer.getByLabel('Amount').fill('200');
  await drawer.getByRole('button', { name: 'Add adjustment' }).click();
  await expect(drawer.getByText('Write a reason of at least 3 letters')).toBeVisible();
  expect(sent).toHaveLength(1);
  await drawer.getByLabel('Reason').fill('Advance of November');
  await drawer.getByRole('button', { name: 'Add adjustment' }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toEqual({
    ...{ method: 'POST', path: `runs/${DRAFT_RUN_ID}/adjustments` },
    body: { userId: AHMED_ID, amountPiasters: -20_000, reason: 'Advance of November' },
  });
});

test('leave approved after the month was locked is suggested as an adjustment', async ({
  page,
}) => {
  await asOwner(page, DRAFT_PATH);
  const sent = await catchChanges(page, { ...DRAFT_RUN, suggestions: [] });
  await expect(page.getByText(/November 2026: request R-1048 was approved later/)).toBeVisible();
  await page.getByRole('button', { name: 'Add adjustment' }).click();
  await expect(page.getByText('Leave decided after payroll was approved')).toHaveCount(0);
  expect(sent[0]).toMatchObject({
    ...{ method: 'POST', path: `runs/${DRAFT_RUN_ID}/suggestions` },
    body: { runId: APPROVED_RUN_ID, action: 'add' },
  });
});

test('approving asks first, names what to check, and leaves a locked month', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'admin', { payroll: true });
  await showRun(page, { status: 'review', payslips: DECIDED });
  await page.goto(DRAFT_PATH);
  const sent = await catchChanges(page, {
    ...{ ...DRAFT_RUN, status: 'approved', payslips: DECIDED, suggestions: [] },
    approvedAt: '2027-01-02T10:00:00Z',
  });
  await page.getByRole('button', { name: 'Approve' }).click();
  const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await expect(dialog.getByText('Approve the payroll of December 2026?')).toBeVisible();
  await expect(dialog.getByText('1 employee has a warning. Check it first.')).toBeVisible();
  await expect(dialog.getByText('41,533.33 EGP')).toBeVisible();
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/Approved on .* and locked/)).toBeVisible();
  expect(sent).toEqual([
    { method: 'POST', path: `runs/${DRAFT_RUN_ID}/approve`, body: { confirm: true } },
  ]);
  for (const name of ['Approve', 'Recalculate', 'Delete draft', 'Back to draft'])
    await expect(page.getByRole('button', { name })).toHaveCount(0);
});

test('a month that is not over, or changed since, cannot be approved', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'admin', { payroll: true });
  await showRun(page, { status: 'review', payslips: DECIDED, monthEnded: false, outdated: true });
  await page.goto(DRAFT_PATH);
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await expect(page.getByText('The month is not over yet, so it cannot be approved')).toBeVisible();
  await expect(page.getByText(/Something changed after this was calculated/)).toBeVisible();
});

test('an approved month is read only, down to its days and adjustments', async ({ page }) => {
  await asOwner(page, `/admin/payroll/${APPROVED_RUN_ID}`);
  await expect(page.getByText(/and locked\./)).toBeVisible();
  await page.getByRole('tab', { name: 'Deducted days' }).click();
  await expect(page.getByText('Absent without a leave request')).toBeVisible();
  await expect(page.getByRole('button', { name: /educt:/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Employees' }).click();
  await page.getByRole('button', { name: 'Ahmed Mohamed' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByRole('button', { name: 'Add adjustment' })).toHaveCount(0);
  await drawer.getByRole('link', { name: 'Open payslip' }).click();
  await expect(page.getByRole('heading', { name: 'Payslip of November 2026' })).toBeVisible();
});

test('a new salary is a new row in the history, from its first day', async ({ page }) => {
  await asOwner(page, '/admin/payroll');
  const sent = await catchChanges(page, AHMED_PAY);
  await page.getByRole('tab', { name: 'Salaries' }).click();
  await page.getByRole('button', { name: 'Ahmed Mohamed' }).click();
  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText(/Changes can start from 1 Dec 2026/)).toBeVisible();
  await expect(drawer.getByText('12,000.00 EGP')).toBeVisible();
  await drawer.getByRole('button', { name: 'Save salary' }).click();
  await expect(drawer.getByText('Enter an amount such as 12000 or 12000.50')).toBeVisible();
  await drawer.getByLabel('New monthly salary').fill('14000.50');
  const starts = drawer.getByRole('textbox', { name: 'Starts on' }).first();
  await starts.fill('15/12/2026');
  await starts.blur();
  await drawer.getByRole('button', { name: 'Save salary' }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toEqual({
    ...{ method: 'POST', path: `people/${AHMED_ID}/salaries` },
    body: { amountPiasters: 1_400_050, startsOn: '2026-12-15' },
  });
  await pickDate(page, 'Last working day', [20, 12, 2026]);
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({ method: 'PUT', body: { leftOn: '2026-12-20' } });
});

test('the calculation settings start with lateness off, and are never called legal rules', async ({
  page,
}) => {
  await asOwner(page, '/admin/payroll');
  const sent = await catchChanges(page, {});
  await page.getByRole('tab', { name: 'How pay is calculated' }).click();
  await expect(page.getByText(/not rules of the law/)).toBeVisible();
  await expect(listField(page, 'Deduction for lateness')).toContainText('Off');
  await pick(page, listField(page, 'Deduction for lateness'), 'The minutes late');
  await page.getByLabel('Sick leave pay (%)').fill('120');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Enter a whole number from 0 to 100')).toBeVisible();
  await page.getByLabel('Sick leave pay (%)').fill('75');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    ...{ method: 'PUT', path: 'settings' },
    body: { dailyRate: 'thirty', lateness: 'minutes', sickPayPercent: 75 },
  });
});

for (const role of ['admin', 'manager', 'employee'] as const)
  test(`${role} who is not the owner has no payroll in the menu and cannot open it`, async ({
    page,
  }) => {
    await prepareApp(page, EN_LIGHT);
    await mockApi(page, role);
    const asked: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/api/payroll/')) asked.push(request.url());
    });
    await page.goto('/admin/payroll');
    await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Payroll' })).toHaveCount(0);
    expect(asked).toEqual([]);
  });

for (const mode of [EN_LIGHT, { ...EN_LIGHT, locale: 'ar' }] as const)
  for (const width of [390, 1101, 1280, 1440, 1920])
    test(`large totals stay inside their cards at ${String(width)}px (${mode.locale})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await prepareApp(page, mode);
      await mockApi(page, 'admin', { payroll: true });
      const totals = {
        ...DRAFT_RUN.totals,
        ...{ deductionsPiasters: 1_234_567_890, netPiasters: 99_999_999_999 },
      };
      await page.route(
        (url) => url.pathname === `/api/payroll/runs/${DRAFT_RUN_ID}`,
        (route) => route.fulfill({ json: { ...DRAFT_RUN, totals } }),
      );
      await page.goto(DRAFT_PATH);
      const amount = page.getByText(/12,345,678\.90/);
      await expect(amount).toBeVisible();
      const outside = await page.locator('main bdi').evaluateAll((amounts) =>
        amounts.flatMap((element) => {
          const card = element.closest('div.rounded-lg');
          if (!card) return [];
          const [inner, outer] = [element, card].map((node) => node.getBoundingClientRect());
          const fits = inner && outer && inner.left >= outer.left && inner.right <= outer.right;
          return fits || element.closest('table') ? [] : [element.textContent];
        }),
      );
      expect(outside).toEqual([]);
    });

test('in the demo payroll can be read and not changed', async ({ page }) => {
  await asOwner(page, '/admin/payroll', { demo: true });
  await expect(page.getByText(/These salaries are made up/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start payroll' })).toHaveCount(0);
  await page.getByRole('link', { name: 'December 2026' }).click();
  await expect(page.getByRole('button', { name: 'Excel' })).toBeVisible();
  for (const name of ['Recalculate', 'Delete draft', 'Send to review', 'Add adjustment'])
    await expect(page.getByRole('button', { name })).toHaveCount(0);
});

test('only the owner can open payroll to Company Admins, and to no other role', async ({
  page,
}) => {
  await asOwner(page, '/admin/roles');
  const box = (role: string) =>
    page.getByRole('checkbox', { name: `View salaries and payroll — ${role}` });
  await expect(box('Company Admin')).toBeEnabled();
  await expect(box('Manager')).toBeDisabled();
  await expect(box('Employee')).toBeDisabled();
});
