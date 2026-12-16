import { describe, expect, it } from 'vitest';
import { parseAcceptLanguage, resolveLocale } from './locale.js';

describe('resolveLocale', () => {
  it.each([
    ['the profile wins', { saved: 'en', device: 'ar', browser: ['ar'], company: 'ar' }, 'en'],
    ['then the device', { device: 'ar', browser: ['en-US'], company: 'en' }, 'ar'],
    ['then an Arabic browser', { browser: ['ar-EG', 'en'], company: 'en' }, 'ar'],
    ['any other browser is English', { browser: ['fr-FR', 'ar'], company: 'ar' }, 'en'],
    ['then the company', { browser: [], company: 'ar' }, 'ar'],
    ['English when nothing is known', {}, 'en'],
    [
      'values that are not languages are skipped',
      { saved: 'de', device: 'xx', browser: ['ar'] },
      'ar',
    ],
    ['"arn" is not Arabic', { browser: ['arn'] }, 'en'],
  ] as const)('%s', (_name, sources, expected) => {
    expect(resolveLocale(sources)).toBe(expected);
  });
});

describe('parseAcceptLanguage', () => {
  it('orders by quality and leaves out wildcards and refused languages', () => {
    expect(parseAcceptLanguage('en;q=0.8, ar-EG, *;q=0.5, fr;q=0')).toEqual(['ar-EG', 'en']);
    expect(parseAcceptLanguage(undefined)).toEqual([]);
    expect(parseAcceptLanguage('')).toEqual([]);
  });
});
