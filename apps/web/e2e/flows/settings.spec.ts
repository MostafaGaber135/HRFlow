// Company settings against a mocked API: the form validates before sending, sends what is on screen, and places
// the office only from a precise position. Managers cannot open the page.
import { expect, test, type Page } from '@playwright/test';
import type { UpdateCompanySettings } from '@hrflow/shared';
import { mockApi } from '../visual/screen-fixtures';
import { prepareApp } from '../visual/screen-steps';
import { SAMPLE_SETTINGS } from '../visual/settings-fixtures';

const EN_LIGHT = { locale: 'en', theme: 'light', reference: 'prototype' } as const;
const NEW_OFFICE = { latitude: 30.0444, longitude: 31.2357 };

/** Opens the page; every save is kept and answered with the settings as sent. */
async function openSettings(page: Page): Promise<UpdateCompanySettings[]> {
  const saves: UpdateCompanySettings[] = [];
  await mockApi(page, 'admin');
  await page.route(
    (url) => url.pathname === '/api/company/settings',
    (route) => {
      if (route.request().method() === 'GET') return route.fallback();
      const sent = route.request().postDataJSON() as UpdateCompanySettings;
      saves.push(sent);
      return route.fulfill({
        json: { ...sent, leavePolicy: { ...SAMPLE_SETTINGS.leavePolicy, ...sent.leavePolicy } },
      });
    },
  );
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/settings');
  await page.getByLabel('Address').waitFor();
  return saves;
}

const save = (page: Page) => page.getByRole('button', { name: 'Save changes' }).click();

test('saves the changed hours, days, radius and leave policy', async ({ page }) => {
  const saves = await openSettings(page);
  await page.getByRole('button', { name: 'Saturday' }).click();
  const start = page.getByRole('textbox', { name: 'Start time' });
  await start.fill('8:30');
  await start.press('Tab');
  await expect(start).toHaveValue('08:30 AM');
  await page.getByRole('slider').press('ArrowRight');
  await page.getByLabel('From the second year').fill('25');
  await save(page);
  await expect(page.getByText('Settings saved')).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(saves[0]?.workplace).toMatchObject({
    workingWeekdays: [0, 1, 2, 3, 4, 6],
    workStart: '08:30',
  });
  expect(saves[0]?.workplace?.radiusMeters).toBeGreaterThan(150);
  expect(saves[0]?.leavePolicy?.annual.days).toBe(25);
  expect(saves[0]?.leavePolicy?.casual.maxDaysPerYear).toBe(7);
});

test('times follow the page language with Western digits', async ({ page }) => {
  await mockApi(page, 'admin');
  await prepareApp(page, { ...EN_LIGHT, locale: 'ar' });
  await page.goto('/admin/settings');
  const end = page.getByRole('textbox', { name: 'نهاية الدوام' });
  await end.waitFor();
  await expect(end).toHaveValue('05:00 م');
  await page.getByRole('button', { name: 'اختر الوقت: نهاية الدوام' }).click();
  const [hours, minutes, halves] = await page.getByRole('listbox').all();
  await expect(hours?.getByRole('option', { selected: true }) ?? end).toHaveText('05');
  await expect(minutes?.getByRole('option') ?? end).toHaveCount(12);
  await expect(halves?.getByRole('option', { selected: true }) ?? end).toHaveText('م');
});

test('refuses an end time before the start and a policy that is not a number', async ({ page }) => {
  const saves = await openSettings(page);
  await page.getByRole('button', { name: 'Choose time: End time' }).click();
  const hours = page.getByRole('listbox', { name: 'End time: hour' });
  await expect(hours).toBeFocused();
  for (let step = 0; step < 3; step += 1) await hours.press('ArrowDown');
  await page
    .getByRole('listbox', { name: 'End time: AM or PM' })
    .getByRole('option', { name: 'AM' })
    .click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: 'End time' })).toHaveValue('08:00 AM');
  await page.getByLabel('Persons with disabilities').fill('');
  await save(page);
  await expect(page.getByText('The end time must be after the start time')).toBeVisible();
  await expect(page.getByText('Enter a whole number in the allowed range')).toBeVisible();
  expect(saves).toHaveLength(0);
});

test('places the office from a precise position only', async ({ page, context }) => {
  const saves = await openSettings(page);
  await context.setGeolocation({ ...NEW_OFFICE, accuracy: 900 });
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page.getByText(/isn't precise enough/)).toBeVisible();
  await expect(page.getByText('30.0074° N, 31.4913° E')).toBeVisible();

  await context.setGeolocation({ ...NEW_OFFICE, accuracy: 12 });
  await page.getByRole('button', { name: 'Use my current location' }).click();
  await expect(page.getByText('30.0444° N, 31.2357° E')).toBeVisible();
  await save(page);
  await expect(page.getByText('Settings saved')).toBeVisible();
  expect(saves[0]?.workplace?.office).toEqual(NEW_OFFICE);
});

test('BUG-G1 places the office by typing or pasting coordinates and by clicking the map', async ({
  page,
}) => {
  const saves = await openSettings(page);
  const [latitude, longitude] = [page.getByLabel('Latitude'), page.getByLabel('Longitude')];
  await latitude.fill('91');
  await save(page);
  await expect(page.getByText('Enter a number from -90 to 90')).toBeVisible();
  expect(saves).toHaveLength(0);
  await latitude.fill('30.0444, 31.2357');
  await expect(longitude).toHaveValue('31.2357');
  await expect(page.getByText('30.0444° N, 31.2357° E')).toBeVisible();
  await expect(page.getByText('Enter a number from -90 to 90')).toBeHidden();
  const map = page.getByRole('region', { name: 'Office location map' });
  await map.click({ position: { x: 60, y: 60 } });
  // Up and to the left of the middle: north-west of the place that was typed.
  await expect(latitude).not.toHaveValue('30.0444');
  expect(Number(await latitude.inputValue())).toBeGreaterThan(30.0444);
  expect(Number(await longitude.inputValue())).toBeLessThan(31.2357);
  await save(page);
  await expect(page.getByText('Settings saved')).toBeVisible();
  expect(saves[0]?.workplace?.office?.latitude).toBe(Number(await latitude.inputValue()));
});

test('BUG-G1 the office restriction can be switched off', async ({ page }) => {
  const saves = await openSettings(page);
  await page.getByRole('switch', { name: 'Check in only near the office' }).click();
  await expect(page.getByText(/check in from anywhere/)).toBeVisible();
  await save(page);
  await expect(page.getByText('Settings saved')).toBeVisible();
  expect(saves[0]?.workplace).toMatchObject({ officeRestricted: false });
});

test('BUG-G2 unsaved changes are kept until the person agrees to leave', async ({ page }) => {
  await openSettings(page);
  await page.getByRole('link', { name: 'Employees' }).first().click();
  await expect(page).toHaveURL(/\/admin\/employees$/);
  await page.getByRole('link', { name: 'Company settings' }).first().click();
  await page.getByLabel('Address').fill('Maadi');
  const question = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  await page.goBack();
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  await expect(page.getByLabel('Address')).toHaveValue('Maadi');
  await page.getByRole('link', { name: 'Employees' }).first().click();
  await question.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/employees$/);
});

test('BUG-G2 a department or a holiday being typed is protected too, a saved form is not', async ({
  page,
}) => {
  await openSettings(page);
  const question = page.getByRole('alertdialog', { name: 'Leave without saving?' });
  const employees = page.getByRole('link', { name: 'Employees' }).first();
  for (const field of [
    page.getByLabel('Name in Arabic').first(),
    page.getByLabel('Arabic name', { exact: true }),
  ]) {
    await field.fill('تجربة');
    await employees.click();
    await question.getByRole('button', { name: 'Stay on this page' }).click();
    await field.fill('');
  }
  await page.getByLabel('Address').fill('Maadi');
  await save(page);
  await expect(page.getByText('Settings saved')).toBeVisible();
  await employees.click();
  await expect(page).toHaveURL(/\/admin\/employees$/);
});

test('refuses a leave policy below the legal minimum and names the article', async ({ page }) => {
  const saves = await openSettings(page);
  await expect(page.getByText(/^Based on Egyptian Labour Law.*pending legal review/)).toBeVisible();
  await expect(page.getByText('Law 14/2025, Art. 124 · legal minimum: 21')).toBeVisible();
  await page.getByLabel('From the second year').fill('20');
  await page.getByLabel('Settle unused annual leave within (years)').fill('4');
  await save(page);
  await expect(
    page.getByText("Can't be less than 21, the legal minimum (Law 14/2025, Art. 124)."),
  ).toBeVisible();
  await expect(
    page.getByText("Can't be more than 3, the legal limit (Law 14/2025, Art. 125)."),
  ).toBeVisible();
  expect(saves).toHaveLength(0);
});

test('a manager is kept out of company settings', async ({ page }) => {
  await mockApi(page, 'manager');
  await prepareApp(page, EN_LIGHT);
  await page.goto('/admin/settings');
  await expect(page.getByRole('heading', { name: "You don't have access" })).toBeVisible();
});
