// The one date field (DD/MM/YYYY, three lists) where dates are entered: the leave period, the team date filter
// and the hire date. Typed dates stay in range, follow each other and name days off.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { locale: 'ar', theme: 'light', reference: 'prototype' } as const;

/** Picks a date in the field named `label`, year first so the day list has the right length. */
async function pickDate(page: Page, label: string, [day, month, year]: [number, number, number]) {
  const part = (name: string) => page.getByRole('combobox', { name: `${label}: ${name}` });
  await part('year').selectOption(String(year));
  await part('month').selectOption(String(month));
  await part('day').selectOption(String(day));
}

const selected = (page: Page, label: string) =>
  ['day', 'month', 'year'].map((name) =>
    page.getByRole('combobox', { name: `${label}: ${name}` }).inputValue(),
  );

test('the leave period can be typed: the end follows the start and days off are named', async ({
  page,
}) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await pickDate(page, 'From', [21, 12, 2026]);
  expect(await Promise.all(selected(page, 'To'))).toEqual(['21', '12', '2026']);
  await expect(page.getByRole('group', { name: 'From' })).toContainText('Monday');
  await pickDate(page, 'To', [23, 12, 2026]);
  await expect(page.getByText('Working days: 3')).toBeVisible();
  await page.getByRole('combobox', { name: 'To: day' }).selectOption('25');
  await expect(page.getByRole('group', { name: 'To' })).toContainText('Friday · day off');
  await expect(page.getByRole('button', { name: '21 Dec 2026', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('a start before today moves to today', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await pickDate(page, 'From', [1, 12, 2026]);
  expect(await Promise.all(selected(page, 'From'))).toEqual(['14', '12', '2026']);
  await expect(page.getByRole('combobox', { name: 'From: year' }).locator('option')).toHaveText([
    '2026',
    '2027',
  ]);
});

test('reads day, month, year from left to right in Arabic too', async ({ page }) => {
  await prepareApp(page, AR_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  const part = (name: string) => page.getByRole('combobox', { name: `من: ${name}` });
  await part('السنة').selectOption('2026');
  await part('الشهر').selectOption('12');
  await part('اليوم').selectOption('21');
  const boxes = await Promise.all(
    ['اليوم', 'الشهر', 'السنة'].map(async (name) => (await part(name).boundingBox())?.x ?? 0),
  );
  expect(boxes).toEqual([...boxes].sort((a, b) => a - b));
  await expect(page.getByRole('group', { name: 'من' })).toContainText('الاثنين');
});

test('the team date filter asks for the picked day', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'manager');
  const asked: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/api/attendance/team') asked.push(url.searchParams.get('date') ?? '');
  });
  await page.goto('/team');
  await expect(page.getByRole('combobox', { name: 'Date: year' })).toHaveValue('2026');
  await page.getByRole('combobox', { name: 'Date: day' }).selectOption('10');
  await expect.poll(() => asked).toContain('2026-12-10');
});
