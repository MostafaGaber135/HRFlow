// How screens look: report tabs, cards of equal height, the short service length, the reminder a person
// can close, and the calendar's "Today" button on a short window.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { AHMED_LEAVE } from '../visual/attendance-fixtures';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;

async function open(page: Page, role: Parameters<typeof mockApi>[1], path: string) {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, role);
  await page.goto(path);
}

const card = (page: Page, text: string) => page.locator('section').filter({ hasText: text });

async function box(locator: Locator) {
  const found = await locator.first().boundingBox();
  if (!found) throw new Error('The element is not on the page');
  return found;
}

async function expectEqualHeights(...cards: Locator[]) {
  const [first, ...others] = await Promise.all(cards.map(box));
  for (const other of others) expect(other.height).toBeCloseTo(first?.height ?? 0, 0);
}

test('9d-C5 reports are in tabs, with one chart per row and equal headline cards', async ({
  page,
}) => {
  await open(page, 'admin', '/reports');
  await page.getByRole('group', { name: 'Attendance rate trend' }).waitFor();
  const [trend, late] = [
    await box(card(page, 'Attendance trend')),
    await box(card(page, 'Late arrivals by department')),
  ];
  expect(late.y).toBeGreaterThan(trend.y + trend.height);
  expect(late.width).toBeCloseTo(trend.width, 0);
  await expectEqualHeights(
    card(page, 'Avg. attendance rate'),
    card(page, 'Absence rate'),
    card(page, 'Avg. daily hours'),
  );
  await page.getByRole('tab', { name: 'Attendance' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'Leave balances 2026' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'PDF' })).toBeHidden();
  await page.getByRole('tab', { name: 'Holidays' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming holidays' })).toBeVisible();
});

test('9d-C5 a report keeps its filters when another tab is opened', async ({ page }) => {
  await open(page, 'admin', '/reports');
  await page.getByRole('tab', { name: 'Leave balances' }).click();
  await page.getByRole('switch').click();
  await page.getByRole('tab', { name: 'Holidays' }).click();
  await page.getByRole('tab', { name: 'Leave balances' }).click();
  await expect(page.getByRole('switch')).toBeChecked();
});

test('9d-C5 cards side by side on Home and My balances are equally high', async ({ page }) => {
  await open(page, 'employee', '/home');
  await page.getByText('Recent requests').waitFor();
  await expect(page.getByText('Casual leave').first()).toBeVisible();
  await expectEqualHeights(card(page, 'Time now'), card(page, 'Daily target'));
  await expectEqualHeights(card(page, 'Monthly attendance'), card(page, 'Recent requests'));
  await page.goto('/leave/balances');
  await page.getByText('Annual leave by year').waitFor();
  await expectEqualHeights(card(page, 'Annual leave by year'), card(page, 'Other leave this year'));
  await expectEqualHeights(card(page, 'Annual leave available'), card(page, 'Since 12 Mar 2023'));
});

test('9d-C5 the service length is short to read and whole to hear', async ({ page }) => {
  await open(page, 'employee', '/leave/balances');
  await expect(page.getByText('3y 9m')).toBeVisible();
  await expect(page.getByText('3 years 9 months')).toBeAttached();
});

test('9d-C5 a closed reminder stays closed until it says something new', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  let warnings = ['TAKEN_BELOW_MINIMUM'];
  await page.route('**/api/leave/overview', (route) =>
    route.fulfill({ json: { ...AHMED_LEAVE, warnings } }),
  );
  await page.goto('/home');
  const reminder = page.getByText(/fewer than 15 days of annual leave/);
  await expect(reminder).toBeVisible();
  await page.getByRole('button', { name: 'Close the reminder' }).click();
  await expect(reminder).toBeHidden();
  await page.reload();
  await page.getByText('Balance: Annual').waitFor();
  await expect(reminder).toBeHidden();
  warnings = ['TAKEN_BELOW_MINIMUM', 'NO_CONSECUTIVE_BLOCK'];
  await page.reload();
  await expect(reminder).toBeVisible();
});

for (const size of [
  { width: 1280, height: 600 },
  { width: 640, height: 360 },
])
  test(`9d-C5 the calendar's Today button can be reached at ${String(size.width)}x${String(size.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await open(page, 'manager', '/team');
    await page
      .getByRole('button', { name: /calendar/i })
      .first()
      .click();
    const today = page.getByRole('button', { name: 'Today', exact: true });
    await today.scrollIntoViewIfNeeded();
    const place = await box(today);
    expect(place.y).toBeGreaterThanOrEqual(0);
    expect(place.y + place.height).toBeLessThanOrEqual(size.height);
    await today.click({ timeout: 3000 });
    await expect(today).toBeHidden();
  });
