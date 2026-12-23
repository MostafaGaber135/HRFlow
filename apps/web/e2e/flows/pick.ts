// Choosing from the app's lists (Select, Combobox, the date parts and the time columns): they are not native
// <select>s, so a test opens the field and clicks the option, as a person would.
import { expect, type Locator, type Page } from '@playwright/test';

/** A Select or a date part is a combobox; a searchable Combobox opens from a button. */
export function listField(scope: Page | Locator, name: string | RegExp): Locator {
  const options = { name, exact: typeof name === 'string' };
  return scope.getByRole('combobox', options).or(scope.getByRole('button', options)).first();
}

/** Opens the list of `field` and picks `option`; the list closes again. */
export async function pick(page: Page, field: Locator, option: string | RegExp): Promise<void> {
  await field.click();
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

/** The date box named `label` (a role query: its group and its calendar button carry the name too). */
export const dateBox = (page: Page, label: string) =>
  page.getByRole('textbox', { name: label, exact: true });

/** Types a date, day first, as people do. */
export async function pickDate(
  page: Page,
  label: string,
  [day, month, year]: [number, number, number],
) {
  const pad = (value: number) => String(value).padStart(2, '0');
  await dateBox(page, label).fill(`${pad(day)}/${pad(month)}/${String(year)}`);
  await dateBox(page, label).blur();
}

/**
 * How long the first page of a PDF may take. The dev server prepares PDF.js's worker (over 1 MB) again for every new
 * browser, 2 to 5 seconds when four tests run at once; the default of 5 seconds made those tests fail now and then.
 */
export const PDF_OPENS = { timeout: 20_000 };
