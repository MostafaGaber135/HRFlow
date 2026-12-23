// Walks the account pages to one of their steps, in either language, for pictures, layout and accessibility.
import { expect, type Page } from '@playwright/test';
import { INVITE_TOKEN, SAMPLE_CODE, WRONG_CODE } from './account-fixtures';

export const ACCOUNT_STEPS = [
  'forgot-email',
  'forgot-code',
  'forgot-code-wrong',
  'forgot-password',
  'forgot-done',
  'invite-email',
  'sign-up-code',
] as const;
/** The end of an invite looks like the end of a reset, so it has no picture of its own. */
export type AccountStep = (typeof ACCOUNT_STEPS)[number] | 'invite-done';

const EMAIL = 'mona.ibrahim@nile-tech.example';
const submit = (page: Page) => page.locator('button[type=submit]').click();
const boxes = (page: Page) => page.locator('[data-slot=otp-input] input');

export async function typeCode(page: Page, code: string): Promise<void> {
  await boxes(page).first().click();
  await page.keyboard.type(code);
}

async function openSignUpCode(page: Page): Promise<void> {
  await page.goto('/signup');
  await page.locator('input[name=companyName]').fill('Nile');
  await page.locator('input[name=fullName]').fill('Mona Ibrahim');
  await page.locator('input[name=email]').fill(EMAIL);
  await page.locator('input[name=password]').fill('A-long-passw0rd');
  await page.getByRole('checkbox').check();
  await submit(page);
  await boxes(page).first().waitFor();
}

export async function openAccountStep(page: Page, step: AccountStep): Promise<void> {
  if (step === 'sign-up-code') return openSignUpCode(page);
  await page.goto(
    step.startsWith('invite')
      ? `/accept-invite#${INVITE_TOKEN}`
      : `/forgot-password#${encodeURIComponent(EMAIL)}`,
  );
  await expect(page.locator('input[name=email]')).toHaveValue(EMAIL);
  if (step.endsWith('email')) return;
  await submit(page);
  await boxes(page).first().waitFor();
  if (step === 'forgot-code') return;
  if (step === 'forgot-code-wrong') {
    await typeCode(page, WRONG_CODE);
    await page.getByRole('alert').waitFor();
    return;
  }
  await typeCode(page, SAMPLE_CODE);
  await page.locator('input[name=password]').waitFor();
  if (step === 'forgot-password') return;
  await page.locator('input[name=password]').fill('A-brand-new-passw0rd');
  await submit(page);
  await page.getByRole('status').first().waitFor();
}
