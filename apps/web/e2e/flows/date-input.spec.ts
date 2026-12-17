// The one date field (DD/MM/YYYY, three small lists) where dates are entered: the leave period, the team date filter
// and the hire date. Typed dates stay in range, follow each other and name days off.
import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { pick } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { locale: 'ar', theme: 'light', reference: 'prototype' } as const;

/** Picks a date in the field named `label`, year first so the day list has the right length. */
async function pickDate(page: Page, label: string, [day, month, year]: [number, number, number]) {
  const part = (name: string) => page.getByRole('combobox', { name: `${label}: ${name}` });
  await pick(page, part('year'), String(year));
  await pick(page, part('month'), String(month).padStart(2, '0'));
  await pick(page, part('day'), String(day).padStart(2, '0'));
}

const selected = (page: Page, label: string) =>
  ['day', 'month', 'year'].map((name) =>
    page.getByRole('combobox', { name: `${label}: ${name}` }).innerText(),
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
  await pick(page, page.getByRole('combobox', { name: 'To: day' }), '25');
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
  await page.getByRole('combobox', { name: 'From: year' }).click();
  await expect(page.getByRole('option')).toHaveText(['2026', '2027']);
  await page.keyboard.press('Escape');
});

test('reads day, month, year from left to right in Arabic too', async ({ page }) => {
  await prepareApp(page, AR_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  const part = (name: string) => page.getByRole('combobox', { name: `من: ${name}` });
  await pick(page, part('السنة'), '2026');
  await pick(page, part('الشهر'), '12');
  await pick(page, part('اليوم'), '21');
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
  await expect(page.getByRole('combobox', { name: 'Date: year' })).toHaveText('2026');
  await pick(page, page.getByRole('combobox', { name: 'Date: day' }), '10');
  await expect.poll(() => asked).toContain('2026-12-10');
});
