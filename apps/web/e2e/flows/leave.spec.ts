// Leave against a mocked API on the design's demo morning: the form validates before sending, sends one
// multipart request, previews the balance and shows the server's refusals; reviewers must explain a rejection;
// drafts are submitted from their page. Employees cannot open Approvals.
import { expect, test, type Page, type Request } from '@playwright/test';
import {
  AHMED_FORM_OPTIONS,
  ahmedRequests,
  requestDetail,
  sampleRequestId,
  saraApprovals,
} from '../visual/leave-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const NOTARY = sampleRequestId('R-1051');
const SICK = sampleRequestId('R-1052');
const MEGABYTE = 1024 * 1024;

/** Answers every leave write with `reply` and keeps the requests. */
async function recordWrites(page: Page, reply: { status: number; body: unknown }) {
  const sent: Request[] = [];
  await page.route(
    (url) => url.pathname.startsWith('/api/leave/'),
    (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      sent.push(route.request());
      return route.fulfill({
        status: reply.status,
        contentType: 'application/json',
        body: JSON.stringify(reply.body),
      });
    },
  );
  return sent;
}

const day = (page: Page, date: string) => page.getByRole('button', { name: date, exact: true });
const submit = (page: Page) => page.getByRole('button', { name: 'Submit request' }).click();

async function fillRequest(page: Page): Promise<void> {
  await day(page, '20 Dec 2026').click();
  await day(page, '22 Dec 2026').click();
  await page.getByRole('textbox', { name: 'Reason' }).fill('Family visit');
}

test.beforeEach(async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
});

test('an empty form names what is missing and sends nothing', async ({ page }) => {
  await mockApi(page, 'employee');
  const sent = await recordWrites(page, { status: 201, body: {} });
  await page.goto('/leave/new');
  await submit(page);
  await expect(page.getByText('Pick a start and end date')).toBeVisible();
  await expect(page.getByText('Please enter a reason')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('weekends, holidays and past days cannot be picked', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await expect(day(page, '13 Dec 2026')).toBeDisabled();
  await expect(day(page, '18 Dec 2026')).toBeDisabled();
  await expect(day(page, '14 Dec 2026')).toBeEnabled();
  await page.getByRole('button', { name: 'Next month' }).click();
  // A holiday's day is named after it.
  await expect(day(page, '7 Jan 2027 · Coptic Christmas')).toBeDisabled();
});

test('the preview follows the dates and stops a request over the balance', async ({ page }) => {
  await mockApi(page, 'employee');
  const sent = await recordWrites(page, { status: 201, body: {} });
  await page.goto('/leave/new');
  await fillRequest(page);
  await expect(page.getByText('Working days: 3')).toBeVisible();
  // Annual and casual days share one account: 7 + 3 used of 21.
  await expect(page.getByText('Used after approval: 13 / 21')).toBeVisible();
  await day(page, '14 Dec 2026').click();
  await day(page, '31 Dec 2026').click();
  await expect(page.getByText(/Choose fewer days or another leave type/)).toBeVisible();
  // Nothing is left "after approval" of a request that cannot be sent.
  await expect(page.getByText('Current balance')).toBeVisible();
  await expect(page.getByText(/Used after approval|Remaining after/)).toHaveCount(0);
  await submit(page);
  await expect(page.getByText('Not enough balance for this period', { exact: true })).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('casual leave is at most two days at a time', async ({ page }) => {
  await mockApi(page, 'employee');
  const sent = await recordWrites(page, { status: 201, body: {} });
  await page.goto('/leave/new');
  await page.getByRole('button', { name: /^Casual leave/ }).click();
  await fillRequest(page);
  await expect(page.getByText('Casual leave is at most 2 days per request')).toBeVisible();
  await expect(page.getByText(/Used after approval|Remaining after/)).toHaveCount(0);
  await submit(page);
  // Once, not beside the dates and in the preview.
  await expect(page.getByText('Casual leave is at most 2 days per request')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('submitting sends the form with its file, then opens the request', async ({ page }) => {
  await mockApi(page, 'employee');
  const sent = await recordWrites(page, {
    status: 201,
    body: requestDetail(NOTARY, 'employee', 'en'),
  });
  await page.goto('/leave/new');
  await fillRequest(page);
  await page.locator('input[type=file]').setInputFiles({
    name: 'note.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  await expect(page.getByText('note.pdf')).toBeVisible();
  await submit(page);
  await expect(page.getByText('Sent to Sara Ali for review')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/requests/${NOTARY}$`));
  expect(sent).toHaveLength(1);
  expect(sent[0]?.headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/);
  const body = sent[0]?.postDataBuffer()?.toString() ?? '';
  for (const part of ['2026-12-20', '2026-12-22', 'Family visit', 'submit', 'note.pdf'])
    expect(body).toContain(part);
});

test('sick leave always needs a medical report', async ({ page }) => {
  await mockApi(page, 'employee');
  const sent = await recordWrites(page, {
    status: 201,
    body: requestDetail(SICK, 'employee', 'en'),
  });
  await page.goto('/leave/new');
  await fillRequest(page);
  await expect(page.getByText('Attachment (optional)')).toBeVisible();
  await page.getByRole('button', { name: /^Sick leave/ }).click();
  await expect(page.getByText('Attachment (required)')).toBeVisible();
  await expect(page.getByText('Sick leave needs a medical report')).toBeVisible();
  await submit(page);
  await expect(page.getByRole('alert')).toContainText('needs a supporting document');
  expect(sent).toHaveLength(0);
  await page.locator('input[type=file]').setInputFiles({
    name: 'report.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7'),
  });
  await submit(page);
  await expect.poll(() => sent.length).toBe(1);
});

test('a wrong or oversized file is refused before sending', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'run.exe', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByText('Choose a PDF, JPG or PNG file')).toBeVisible();
  const buffer = Buffer.alloc(5 * MEGABYTE + 1);
  await input.setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer });
  await expect(page.getByText('The file is larger than 5 MB')).toBeVisible();
});

test('the server has the last word: an overlap shows under the dates', async ({ page }) => {
  await mockApi(page, 'employee');
  await recordWrites(page, { status: 409, body: { error: 'Overlap.', code: 'LEAVE_OVERLAP' } });
  await page.goto('/leave/new');
  await fillRequest(page);
  await submit(page);
  await expect(page.getByText('There is already a request on some of these days')).toBeVisible();
  await expect(page.getByText(/Used after approval|Remaining after/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/leave\/new$/);
});

test('a damaged file is told apart from a file of another type', async ({ page }) => {
  await mockApi(page, 'employee');
  await recordWrites(page, { status: 422, body: { error: 'No.', code: 'ATTACHMENT_MISMATCH' } });
  await page.goto('/leave/new');
  const file = page.locator('input[type=file]');
  const content = Buffer.from('not a pdf');
  await file.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: content });
  await expect(page.getByText('Choose a PDF, JPG or PNG file')).toBeVisible();
  await file.setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: content });
  await fillRequest(page);
  await submit(page);
  await expect(page.getByText(/^The file's content doesn't match its type/)).toBeVisible();
});

test('My requests filters by status and opens a request', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/requests');
  await expect(page.getByText('4 requests')).toBeVisible();
  await page.getByRole('radio', { name: 'Pending' }).click();
  await expect(page.getByText('1 request', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'R-1051' }).click();
  await expect(page.getByText('Waiting for review by Sara Ali')).toBeVisible();
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/requests$/);
});

test('rejecting needs a comment; approving does not', async ({ page }) => {
  await mockApi(page, 'manager');
  const detail = requestDetail(SICK, 'manager', 'en');
  const sent = await recordWrites(page, { status: 200, body: detail });
  await page.goto('/approvals');
  const row = page.getByRole('row').filter({ hasText: 'Mahmoud Hassan' });
  await row.getByRole('button', { name: 'Reject' }).click();
  await expect(row.getByText('Please add a reason for rejecting')).toBeVisible();
  expect(sent).toHaveLength(0);
  await row.getByRole('textbox', { name: 'Comment' }).fill('Please attach the report');
  await row.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('Request rejected')).toBeVisible();
  expect(new URL(sent[0]?.url() ?? '').pathname).toBe(`/api/leave/approvals/${SICK}/reject`);
  expect(sent[0]?.postDataJSON()).toEqual({ comment: 'Please attach the report' });
  await row.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Request approved')).toBeVisible();
});

test('a draft is submitted from its page', async ({ page }) => {
  await mockApi(page, 'employee');
  const pending = requestDetail(NOTARY, 'employee', 'en');
  const viewer = { canDecide: false, canSubmit: true, canWithdraw: false };
  const draft = { ...pending, status: 'draft', submittedAt: null, viewer };
  await page.route(`**/api/leave/requests/${NOTARY}`, (route) => route.fulfill({ json: draft }));
  const sent = await recordWrites(page, { status: 200, body: pending });
  await page.goto(`/requests/${NOTARY}`);
  await expect(page.getByText('Ready to submit')).toBeVisible();
  await page.getByRole('button', { name: 'Submit now' }).click();
  await expect(page.getByText('Request submitted')).toBeVisible();
  expect(new URL(sent[0]?.url() ?? '').pathname).toBe(`/api/leave/requests/${NOTARY}/submit`);
});

test('someone else’s request says not found, and employees cannot open Approvals', async ({
  page,
}) => {
  await mockApi(page, 'employee');
  await page.goto('/requests/00000000-0000-4000-b000-000000009999');
  await expect(page.getByText('Request not found')).toBeVisible();
  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
});

test('reasons line up at the start of their column whatever language they are in', async ({
  page,
}) => {
  await mockApi(page, 'manager', { locale: 'en' });
  const queue = saraApprovals('en');
  const [first, ...rest] = queue.items;
  if (!first) throw new Error('The sample queue is empty');
  await page.route(
    (url) => url.pathname === '/api/leave/approvals',
    (route) =>
      route.fulfill({
        json: { ...queue, items: [{ ...first, reason: 'رحلة عائلية إلى الأقصر' }, ...rest] },
      }),
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/approvals');
  const startOf = async (text: string) => (await page.getByTitle(text).boundingBox())?.x;
  await page.getByTitle('رحلة عائلية إلى الأقصر').waitFor();
  expect(await startOf('رحلة عائلية إلى الأقصر')).toBe(await startOf('Family trip to Luxor'));
});

test('the missing-reason error leaves when typing or acting on another row', async ({ page }) => {
  await mockApi(page, 'manager', { locale: 'en' });
  await recordWrites(page, { status: 409, body: { error: 'x', code: 'REQUEST_STATE_CHANGED' } });
  await prepareApp(page, EN_LIGHT);
  await page.goto('/approvals');
  const error = page.getByText('Please add a reason for rejecting');
  const row = (name: string) => page.getByRole('row').filter({ hasText: name });

  await row('Omar Khaled').getByRole('button', { name: 'Reject' }).click();
  await expect(error).toHaveCount(1);
  await row('Omar Khaled').getByRole('textbox').fill('N');
  await expect(error).toHaveCount(0);

  await row('Omar Khaled').getByRole('textbox').fill('');
  await row('Omar Khaled').getByRole('button', { name: 'Reject' }).click();
  await row('Yasmin Adel').getByRole('button', { name: 'Reject' }).click();
  await expect(error).toHaveCount(1);
  await expect(row('Omar Khaled').getByText('Please add a reason for rejecting')).toHaveCount(0);
  await row('Tarek Mansour').getByRole('button', { name: 'Approve' }).click();
  await expect(error).toHaveCount(0);
});

test('BUG-E2 the form says before sending that nobody else can approve', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.route('**/api/leave/requests/form-options', async (route) => {
    const response = { ...AHMED_FORM_OPTIONS, approver: { kind: 'automatic', person: null } };
    await route.fulfill({ json: response });
  });
  const approved = { ...requestDetail(NOTARY, 'employee', 'en'), status: 'approved' };
  await recordWrites(page, { status: 201, body: { ...approved, approver: null } });
  await page.goto('/leave/new');
  await expect(
    page.getByText('There is no other approver, so your request is approved when you submit it'),
  ).toBeVisible();
  await expect(page.getByText(/Nobody else can approve your leave/)).toBeVisible();
  await fillRequest(page);
  await submit(page);
  await expect(page.getByText('Request approved')).toBeVisible();
});

test('BUG-E5 the form names the admins when there is no line manager', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.route('**/api/leave/requests/form-options', (route) =>
    route.fulfill({ json: { ...AHMED_FORM_OPTIONS, approver: { kind: 'admins', person: null } } }),
  );
  await page.goto('/leave/new');
  await expect(page.getByText(/it goes to the Company Admins/)).toBeVisible();
  await expect(page.getByText(/line manager/)).toHaveCount(0);
});

test('BUG-E7 someone else’s request highlights Approvals, whatever link opened it', async ({
  page,
}) => {
  await mockApi(page, 'manager', { locale: 'en' });
  await page.goto(`/requests/${SICK}`);
  await expect(page).toHaveURL(new RegExp(`/approvals/${SICK}$`));
  await expect(page.getByRole('link', { name: /^Approvals/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('link', { name: 'My requests' })).not.toHaveAttribute('aria-current');
});

/** Opens one of Ahmed's requests as a draft the mocked API lets them change. */
async function openDraft(page: Page, change: object = {}) {
  await mockApi(page, 'employee');
  const draft = {
    ...requestDetail(NOTARY, 'employee', 'en'),
    ...{ status: 'draft', submittedAt: null, attachment: null },
    viewer: { canDecide: false, canSubmit: true, canWithdraw: false },
    ...change,
  };
  await page.route(`**/api/leave/requests/${NOTARY}`, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: draft }) : route.fallback(),
  );
  await page.goto(`/requests/${NOTARY}`);
  return draft;
}

test('BUG-E3 a pending request is withdrawn after a question', async ({ page }) => {
  await mockApi(page, 'employee');
  const pending = requestDetail(NOTARY, 'employee', 'en');
  const at = '2026-12-14T08:00:00.000Z';
  const withdrawn = {
    ...pending,
    ...{ status: 'cancelled', approver: null },
    viewer: { canDecide: false, canSubmit: false, canWithdraw: false },
    history: [{ id: NOTARY, event: 'withdrawn', actor: null, at }, ...(pending?.history ?? [])],
  };
  const sent = await recordWrites(page, { status: 200, body: withdrawn });
  await page.goto(`/requests/${NOTARY}`);
  await page.getByRole('button', { name: 'Withdraw request' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByRole('button', { name: 'Keep request' }).click();
  expect(sent).toHaveLength(0);
  await page.getByRole('button', { name: 'Withdraw request' }).click();
  await dialog.getByRole('button', { name: 'Withdraw request' }).click();
  await expect(page.getByText('Request withdrawn')).toBeVisible();
  expect(new URL(sent[0]?.url() ?? '').pathname).toBe(`/api/leave/requests/${NOTARY}/withdraw`);
});

test('BUG-K2 a draft is edited on the same form, filled in', async ({ page }) => {
  const draft = await openDraft(page);
  const writes: Request[] = [];
  await page.route(`**/api/leave/requests/${NOTARY}`, (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    writes.push(route.request());
    return route.fulfill({ json: draft });
  });
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/requests/${NOTARY}/edit$`));
  await expect(page.getByRole('heading', { name: 'Edit draft' })).toBeVisible();
  const reason = page.getByRole('textbox', { name: 'Reason' });
  await expect(reason).toHaveValue(/.+/);
  await reason.fill('A new reason');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('Draft saved')).toBeVisible();
  expect(writes[0]?.postData()).toContain('A new reason');
  expect(writes[0]?.postData()).toContain('savedFile');
});

test('BUG-K2 a draft is discarded after a question', async ({ page }) => {
  await openDraft(page);
  const removed: string[] = [];
  await page.route(`**/api/leave/requests/${NOTARY}`, (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    removed.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard draft' }).click();
  await expect(page.getByText('Draft discarded')).toBeVisible();
  await expect(page).toHaveURL(/\/requests$/);
  expect(removed).toHaveLength(1);
});

test('BUG-K3 a draft without its document says so and cannot be sent', async ({ page }) => {
  await openDraft(page, { type: 'sick' });
  await expect(page.getByText('Attach the required document before submitting')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit now' })).toBeDisabled();
});

test('BUG-K5 a draft shows a dash instead of a submission date', async ({ page }) => {
  await mockApi(page, 'employee');
  const list = ahmedRequests(null);
  const items = list.items.map((item, index) =>
    index === 0 ? { ...item, status: 'draft', submittedAt: null } : item,
  );
  await page.route(
    (url) => url.pathname === '/api/leave/requests',
    (route) => route.fulfill({ json: { ...list, items } }),
  );
  await page.goto('/requests');
  const row = page.getByRole('row').filter({ hasText: 'Draft' });
  await expect(row.getByRole('cell', { name: '—' })).toBeVisible();
});

test('BUG-E1 maternity leave asks for a recorded gender', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.route('**/api/leave/requests/form-options', (route) =>
    route.fulfill({ json: { ...AHMED_FORM_OPTIONS, gender: null } }),
  );
  const sent = await recordWrites(page, { status: 201, body: {} });
  await page.goto('/leave/new');
  await page.getByRole('button', { name: /^Maternity leave/ }).click();
  await fillRequest(page);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText(/Maternity leave needs your gender on file/)).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('a period across two leave years shows the days of each year', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await day(page, '30 Dec 2026').click();
  await page.getByRole('button', { name: 'Next month' }).click();
  await day(page, '4 Jan 2027').click();
  await expect(page.getByText('This period touches two leave years')).toBeVisible();
  await expect(page.getByText('Leave year 2026')).toBeVisible();
  await expect(page.getByText('Leave year 2027')).toBeVisible();
  await expect(page.getByLabel('Annual leave: 11 to 9')).toBeVisible();
});
