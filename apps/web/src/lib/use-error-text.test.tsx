// BUG-B2: a refused request says how long to wait, in words that fit the number, in both languages.
import type { Locale } from '@hrflow/shared';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/app/providers/locale-provider';
import { ApiRequestError } from './api-client';
import { useErrorText } from './use-error-text';

function textFor(locale: Locale, error: unknown): string {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
  );
  return renderHook(() => useErrorText(), { wrapper }).result.current(error);
}
const tooMany = (seconds: number) => new ApiRequestError(429, 'RATE_LIMITED', undefined, seconds);

describe('BUG-B2 the wait in a "too many" message', () => {
  it.each([
    ['en', 1, 'Too many requests. Try again in 1 second'],
    ['en', 42, 'Too many requests. Try again in 42 seconds'],
    ['en', 60, 'Too many requests. Try again in 1 minute'],
    ['en', 1056, 'Too many requests. Try again in 18 minutes'],
    ['ar', 2, 'طلبات كثيرة. حاول مرة أخرى بعد ثانيتين'],
    ['ar', 120, 'طلبات كثيرة. حاول مرة أخرى بعد دقيقتين'],
    ['ar', 300, 'طلبات كثيرة. حاول مرة أخرى بعد 5 دقائق'],
    ['ar', 1056, 'طلبات كثيرة. حاول مرة أخرى بعد 18 دقيقة'],
  ] as const)('BUG-B2 %s, %i seconds', (locale, seconds, text) => {
    expect(textFor(locale, tooMany(seconds))).toBe(text);
  });

  it('BUG-B2 adds nothing to other failures', () => {
    const wrong = new ApiRequestError(401, 'INVALID_CREDENTIALS');
    expect(textFor('en', wrong)).toBe('Email or password is incorrect.');
    expect(textFor('en', new Error('x'))).toBe('Something went wrong. Try again.');
  });
});
