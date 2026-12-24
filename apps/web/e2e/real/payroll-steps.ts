// Payroll with nothing mocked: the owner enters their own salary, starts the current month, reads how the pay
// was worked out and downloads the Excel summary. The month is still running, so it cannot be approved.
import { expect, type Page } from '@playwright/test';

export async function draftPayroll(page: Page, owner: string): Promise<void> {
  await page.goto('/admin/payroll');
  await page.getByRole('tab', { name: 'Salaries' }).click();
  await page.getByRole('table').getByRole('button', { name: owner }).click();
  const person = page.getByRole('dialog', { name: owner });
  // A first salary starts on the hire date, already filled in.
  await person.getByLabel('New monthly salary').fill('12000');
  await person.getByRole('button', { name: 'Save salary' }).click();
  await expect(person.getByText('12,000.00 EGP')).toBeVisible();
  await person.getByRole('button', { name: 'Close' }).last().click();

  await page.getByRole('tab', { name: 'Months' }).click();
  await page.getByRole('combobox', { name: 'Month' }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: 'Start payroll' }).click();
  await expect(page.getByRole('heading', { name: /^Payroll of / })).toBeVisible();
  await page.getByRole('table').getByRole('button', { name: owner }).click();
  await expect(page.getByRole('dialog').getByText(/12,000\.00 EGP × \d+ ÷ \d+/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();

  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  expect((await file).suggestedFilename()).toMatch(/^payroll-\d{4}-\d{2}\.xlsx$/);
  await expect(page.getByText(/cannot be approved/)).toBeVisible();

  await page.goto('/my-month');
  await expect(page.getByText('Not final', { exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('EGP');
}
