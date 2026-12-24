// Attendance against a mocked API on the design's demo morning: checking in sends only the device's location
// fix and whether a day off was confirmed (never a time), outside the zone the button is off, check-out needs the confirm dialog, the server's
// refusal wins over the device, and the team table filters through the API. Employees can't open /team.
import { expect, test, type Page } from '@playwright/test';
import { AT_DESK, SARA_TEAM, todayAttendance } from '../visual/attendance-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { listField, pick } from './pick';

interface Sent {
  path: string;
  body: unknown;
}

/** About 1.1 km north of the office: well outside its 150 m zone. */
const FAR_AWAY = { latitude: AT_DESK.latitude + 0.01, longitude: AT_DESK.longitude };
const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;

async function recordAttendanceWrites(page: Page, reply: { status: number; body: unknown }) {
  const sent: Sent[] = [];
  await page.route(
    (url) =>
      url.pathname === '/api/attendance/check-in' || url.pathname === '/api/attendance/check-out',
    (route) => {
      const request = route.request();
      sent.push({ path: new URL(request.url()).pathname, body: request.postDataJSON() as unknown });
      return route.fulfill({
        status: reply.status,
        contentType: 'application/json',
        body: JSON.stringify(reply.body),
      });
    },
  );
  return sent;
}

const checkInButton = (page: Page) => page.getByRole('button', { name: 'Check in', exact: true });

test.beforeEach(async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
});

test('checking in sends the location fix only, then offers Check out', async ({ page }) => {
  await mockApi(page, 'employee');
  const sent = await recordAttendanceWrites(page, { status: 200, body: todayAttendance(true) });
  await page.goto('/home');
  await expect(page.getByText('Inside office zone · 42 m')).toBeVisible();
  await checkInButton(page).click();
  await expect(page.getByText('Checked in', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check out', exact: true })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]?.path).toBe('/api/attendance/check-in');
  expect(Object.keys(sent[0]?.body as object).sort()).toEqual([
    'accuracyMeters',
    'confirmDayOff',
    'latitude',
    'longitude',
  ]);
});

test('outside the office zone the button is off and says why', async ({ page }) => {
  await page.context().setGeolocation({ ...FAR_AWAY, accuracy: 12 });
  await mockApi(page, 'employee');
  await page.goto('/home');
  await expect(page.getByText(/^Outside office zone/)).toBeVisible();
  await expect(checkInButton(page)).toBeDisabled();
  await expect(page.getByText('Move closer to the office to check in')).toBeVisible();
});

test('the server has the last word: a refused check-in shows its reason', async ({ page }) => {
  await mockApi(page, 'employee');
  await recordAttendanceWrites(page, {
    status: 422,
    body: { error: 'Outside the office zone.', code: 'OUTSIDE_OFFICE_ZONE' },
  });
  await page.goto('/home');
  await checkInButton(page).click();
  await expect(page.getByText('Move closer to the office to check in')).toBeVisible();
  await expect(checkInButton(page)).toBeVisible();
});

test('check-out happens only after confirming in the dialog', async ({ page }) => {
  await mockApi(page, 'employee', { checkedIn: true });
  const done = { ...todayAttendance(true) };
  const record = done.record ? { ...done.record, checkOutAt: '2026-12-14T15:05:00.000Z' } : null;
  const sent = await recordAttendanceWrites(page, { status: 200, body: { ...done, record } });
  await page.goto('/home');
  const checkOut = page.getByRole('button', { name: 'Check out', exact: true });
  await checkOut.click();
  const dialog = page.getByRole('alertdialog');
  // 08:52 is well before 17:00, so the dialog says the day is not over.
  await expect(dialog).toContainText('Leave early?');
  await expect(dialog).toContainText('05:00 PM');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toHaveLength(0);
  await checkOut.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm check-out' }).click();
  await expect(page.getByText('Checked out', { exact: true }).first()).toBeVisible();
  expect(sent).toEqual([{ path: '/api/attendance/check-out', body: { confirmEarly: true } }]);
});

test('BUG-G1 without the office restriction a check-in needs and sends no location', async ({
  page,
}) => {
  await page.context().clearPermissions();
  await mockApi(page, 'employee');
  const anywhere = { ...todayAttendance(false), office: null };
  await page.route('**/api/attendance/today', (route) => route.fulfill({ json: anywhere }));
  const sent = await recordAttendanceWrites(page, { status: 200, body: todayAttendance(true) });
  await page.goto('/home');
  await checkInButton(page).click();
  await expect(page.getByText('Checked in', { exact: true })).toBeVisible();
  expect(sent[0]?.body).toEqual({ confirmDayOff: false });
});

test('BUG-D3 a day off is confirmed before checking in', async ({ page }) => {
  await mockApi(page, 'employee');
  const friday = { ...todayAttendance(false), dayOff: 'weekend' };
  await page.route('**/api/attendance/today', (route) => route.fulfill({ json: friday }));
  const sent = await recordAttendanceWrites(page, { status: 200, body: todayAttendance(true) });
  await page.goto('/home');
  await checkInButton(page).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Check in on a day off?');
  expect(sent).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Check in anyway' }).click();
  await expect(page.getByText('Checked in', { exact: true })).toBeVisible();
  expect(sent[0]?.body).toMatchObject({ confirmDayOff: true });
});

test('BUG-D3 asks when only the server knows it is a day off', async ({ page }) => {
  await mockApi(page, 'employee');
  await recordAttendanceWrites(page, {
    status: 409,
    body: { error: 'Today is a day off.', code: 'DAY_OFF_CONFIRMATION' },
  });
  await page.goto('/home');
  await checkInButton(page).click();
  await expect(page.getByRole('alertdialog')).toContainText('Check in on a day off?');
});

test('BUG-D5 BUG-D6 without an office the message names no zone, and the target is the shift', async ({
  page,
}) => {
  await mockApi(page, 'employee');
  const today = { ...todayAttendance(false), office: null, dailyTargetMinutes: 450 };
  await page.route('**/api/attendance/today', (route) => route.fulfill({ json: today }));
  await recordAttendanceWrites(page, {
    status: 200,
    body: { ...todayAttendance(true), office: null },
  });
  await page.goto('/home');
  await expect(page.getByText('Daily target: 7h 30m')).toBeVisible();
  await checkInButton(page).click();
  await expect(page.getByText('Checked in', { exact: true })).toBeVisible();
  await expect(page.getByText('08:52 AM').first()).toBeVisible();
  await expect(page.getByText(/office zone/i)).toHaveCount(0);
});

test('BUG-D1 BUG-D7 the team table shows a dash, the flags, and every status filter', async ({
  page,
}) => {
  await mockApi(page, 'manager');
  const [first, second, ...others] = SARA_TEAM.items;
  if (!first || !second) throw new Error('The sample team is empty');
  const items = [
    { ...first, status: 'untracked' },
    { ...second, status: 'present', workedOnDayOff: true, leftEarly: true },
    ...others,
  ];
  await page.route(/\/api\/attendance\/team/, (route) =>
    route.fulfill({ json: { ...SARA_TEAM, items } }),
  );
  await page.goto('/team');
  await expect(page.getByRole('row').nth(1)).toContainText('Attendance had not started yet');
  await expect(page.getByRole('row').nth(2)).toContainText('Worked on a day off');
  await expect(page.getByRole('row').nth(2)).toContainText('Left early');
  await listField(page, 'Status').click();
  await expect(page.getByRole('option')).toHaveText([
    'All statuses',
    'Present',
    'Late',
    'Absent',
    'Not checked in',
    'On leave',
    'Weekend',
    'Holiday',
    'Worked on a day off',
  ]);
});

test('the team table filters by name and status through the API', async ({ page }) => {
  await mockApi(page, 'manager');
  const queries: URLSearchParams[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/attendance/team') queries.push(url.searchParams);
  });
  await page.goto('/team');
  await expect(page.getByRole('row')).toHaveCount(7);
  await expect(listField(page, 'Department')).toBeDisabled();
  await page.getByRole('searchbox', { name: 'Search' }).fill('Sara');
  await expect.poll(() => queries.at(-1)?.get('q')).toBe('Sara');
  await pick(page, listField(page, 'Status'), 'Late');
  await expect.poll(() => queries.at(-1)?.get('status')).toBe('late');
  await page.getByRole('button', { name: 'Reset' }).click();
  // The unfiltered list is still cached, so Reset shows it again without a new request.
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  await expect(listField(page, 'Status')).toHaveText('All statuses');
  await expect(page.getByRole('row')).toHaveCount(8);
});

test('an employee cannot open team attendance', async ({ page }) => {
  await mockApi(page, 'employee');
  await page.goto('/team');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
});
