import { describe, expect, it } from 'vitest';
import { PASSWORD_MIN_LENGTH, signInSchema, signUpSchema } from './auth.js';

const VALID_SIGN_UP = {
  companyName: 'Nile Tech Solutions',
  fullName: 'Hoda Fathy',
  email: '  Hoda.Fathy@Nile-Tech.example ',
  password: 'a'.repeat(PASSWORD_MIN_LENGTH),
  teamSize: '1-10',
  acceptTerms: true,
  locale: 'en',
};

describe('signUpSchema', () => {
  it('normalises the email to trimmed lower case', () => {
    expect(signUpSchema.parse(VALID_SIGN_UP).email).toBe('hoda.fathy@nile-tech.example');
  });

  it('rejects passwords shorter than the design minimum', () => {
    const result = signUpSchema.safeParse({
      ...VALID_SIGN_UP,
      password: 'a'.repeat(PASSWORD_MIN_LENGTH - 1),
    });
    expect(result.success).toBe(false);
  });

  it('rejects a password made of spaces', () => {
    expect(signUpSchema.safeParse({ ...VALID_SIGN_UP, password: ' '.repeat(12) }).success).toBe(
      false,
    );
  });

  it('requires the terms to be accepted', () => {
    expect(signUpSchema.safeParse({ ...VALID_SIGN_UP, acceptTerms: false }).success).toBe(false);
  });

  it('strips unknown fields such as a client-supplied companyId', () => {
    const parsed = signUpSchema.parse({ ...VALID_SIGN_UP, companyId: 'attacker-chosen' });
    expect(parsed).not.toHaveProperty('companyId');
  });
});

describe('signInSchema', () => {
  it('accepts any non-empty password so old passwords fail with the generic error', () => {
    expect(
      signInSchema.safeParse({ email: 'a@b.eg', password: 'x', remember: false }).success,
    ).toBe(true);
  });

  it('rejects an invalid email', () => {
    expect(
      signInSchema.safeParse({ email: 'not-an-email', password: 'x', remember: true }).success,
    ).toBe(false);
  });
});
