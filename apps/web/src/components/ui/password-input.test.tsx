import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it } from 'vitest';
import { createI18n } from '@/i18n';
import { PasswordInput } from './password-input';

afterEach(cleanup);

it.each([
  ['ar', 'إظهار كلمة المرور'],
  ['en', 'Show password'],
] as const)('shows and hides the password (%s)', (locale, name) => {
  render(
    <I18nextProvider i18n={createI18n(locale)}>
      <PasswordInput aria-label="secret" defaultValue="abc" />
    </I18nextProvider>,
  );
  const field = screen.getByLabelText('secret');
  const eye = screen.getByRole('button', { name });
  expect(field).toHaveAttribute('type', 'password');
  expect(field).toHaveAttribute('dir', 'ltr');
  expect(eye).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(eye);
  expect(field).toHaveAttribute('type', 'text');
  expect(eye).toHaveAttribute('aria-pressed', 'true');
  expect(field).toHaveValue('abc');
});
