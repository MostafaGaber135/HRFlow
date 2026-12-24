// The one date field: DD/MM/YYYY typed or picked from its calendar, wherever dates are entered. A date outside the
// allowed range is refused with a message, never swapped for another one.
import { expect, test } from '@playwright/test';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { dateBox, pick, pickDate } from './pick';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const AR_LIGHT = { locale: 'ar', theme: 'light', reference: 'prototype' } as const;

test('UX-C4 the leave period can be typed: the end follows and days off are named', async ({
  page,
}) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await dateBox(page, 'From').pressSequentially('21122026');
  await expect(dateBox(page, 'From')).toHaveValue('21/12/2026');
  await expect(dateBox(page, 'To')).toHaveValue('21/12/2026');
  await expect(page.getByRole('group', { name: 'From' })).toContainText('Monday');
  await pickDate(page, 'To', [23, 12, 2026]);
  await expect(page.getByText('Working days: 3')).toBeVisible();
  await pickDate(page, 'To', [25, 12, 2026]);
  await expect(page.getByRole('group', { name: 'To' })).toContainText('Friday · day off');
  await expect(page.getByRole('button', { name: '21 Dec 2026', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('UX-C4 retyping the end keeps the start, and an impossible date says so', async ({ page }) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await pickDate(page, 'From', [21, 12, 2026]);
  await dateBox(page, 'To').fill('31/02/2027');
  await dateBox(page, 'To').blur();
  await expect(page.getByText('Enter a real date as DD/MM/YYYY')).toBeVisible();
  await expect(dateBox(page, 'To')).toHaveValue('31/02/2027');
  await expect(dateBox(page, 'From')).toHaveValue('21/12/2026');
});

test('UX-C4 a start before today is refused with the allowed dates, not changed', async ({
  page,
}) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await pickDate(page, 'From', [1, 12, 2026]);
  await expect(dateBox(page, 'From')).toHaveValue('01/12/2026');
  await expect(dateBox(page, 'From')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('group', { name: 'From' }).getByRole('alert')).toContainText(
    /Leave cannot be requested for a past date. Choose .*14.* or later/,
  );
});

test('UX-C4 the calendar jumps to a year, moves by keyboard and fills the box', async ({
  page,
}) => {
  await prepareApp(page, EN_LIGHT);
  await mockApi(page, 'admin');
  await page.goto('/admin/employees');
  await page.getByRole('button', { name: 'Add and invite employee' }).first().click();
  await page.getByRole('button', { name: 'Open calendar: Hire date' }).click();
  await pick(page, page.getByRole('combobox', { name: 'Year' }), '1998');
  await pick(page, page.getByRole('combobox', { name: 'Month' }), 'March');
  await page.getByRole('button', { name: '10 Mar 1998' }).click();
  await expect(dateBox(page, 'Hire date')).toHaveValue('10/03/1998');
  await page.getByRole('button', { name: 'Open calendar: Hire date' }).click();
  await expect(page.getByRole('button', { name: '10 Mar 1998' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('Enter');
  await expect(dateBox(page, 'Hire date')).toHaveValue('11/04/1998');
});

test('UX-C4 the date reads day first, left to right, in Arabic too', async ({ page }) => {
  await prepareApp(page, AR_LIGHT);
  await mockApi(page, 'employee');
  await page.goto('/leave/new');
  await dateBox(page, 'من').pressSequentially('٢١١٢٢٠٢٦');
  await expect(dateBox(page, 'من')).toHaveValue('21/12/2026');
  await expect(dateBox(page, 'من')).toHaveAttribute('dir', 'ltr');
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
  await expect(dateBox(page, 'Date')).toHaveValue('14/12/2026');
  await pickDate(page, 'Date', [10, 12, 2026]);
  await expect.poll(() => asked).toContain('2026-12-10');
});
