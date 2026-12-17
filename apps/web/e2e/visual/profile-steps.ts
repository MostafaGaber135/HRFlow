// Opens the profile page in one of its states, in either language, for pictures, layout and accessibility.
import { expect, type Page } from '@playwright/test';
import { SAMPLE_CODE } from './account-fixtures';
import { typeCode } from './account-steps';
import { samplePicture } from './profile-fixtures';

export const PROFILE_STEPS = ['page', 'crop', 'password', 'email', 'email-code'] as const;
export type ProfileStep = (typeof PROFILE_STEPS)[number];

const WIDE = { width: 120, height: 80 };

/** The buttons of the sign-in card: change e-mail, then change password. */
async function openDrawer(page: Page, which: 'email' | 'password'): Promise<void> {
  const card = page.locator('section', { hasText: '••••••••' });
  await card
    .getByRole('button')
    .nth(which === 'email' ? 0 : 1)
    .click();
  await page.getByRole('dialog').waitFor();
}

export async function choosePicture(page: Page): Promise<void> {
  await page.getByTestId('picture-file').setInputFiles({
    name: 'me.png',
    mimeType: 'image/png',
    buffer: samplePicture(WIDE.width, WIDE.height),
  });
  await page.getByRole('application').waitFor();
}

export async function openProfileStep(page: Page, step: ProfileStep): Promise<void> {
  await page.goto('/profile');
  await expect(page.locator('input[name=nameEn]')).not.toHaveValue('');
  if (step === 'page') return;
  if (step === 'crop') return choosePicture(page);
  await openDrawer(page, step === 'password' ? 'password' : 'email');
  if (step !== 'email-code') return;
  await page.locator('input[name=email]').fill('ahmed.new@nile-tech.example');
  await page.locator('input[name=currentPassword]').fill('my-current-password');
  await page.getByRole('dialog').locator('button[type=submit]').click();
  // First the code from the current mailbox, then the one sent to the new address.
  await page.locator('[data-slot=otp-input]').waitFor();
  await typeCode(page, SAMPLE_CODE);
  await expect(page.getByRole('dialog')).toContainText('ahmed.new@nile-tech.example');
  await page.locator('[data-slot=otp-input]').waitFor();
}
