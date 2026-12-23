import { describe, expect, it } from 'vitest';
import { dateText, parseDateText, typeDate } from './date-text';

/** Types character by character, as a person does. */
const typed = (text: string) =>
  Array.from(text).reduce((shown, char) => typeDate(shown + char, shown), '');

describe('UX-C4 typed dates', () => {
  it('adds the slashes while the digits are typed', () => {
    expect(typed('14')).toBe('14/');
    expect(typed('14122026')).toBe('14/12/2026');
    expect(typed('14/12/2026')).toBe('14/12/2026');
    expect(typed('1/2/2026')).toBe('1/2/2026');
    expect(typed('١٤١٢٢٠٢٦')).toBe('14/12/2026');
  });

  it('lets a slash be deleted, and stops after the year', () => {
    expect(typeDate('14', '14/')).toBe('14');
    expect(typeDate('14/12/20261', '14/12/2026')).toBe('14/12/2026');
    expect(typeDate('', '1')).toBe('');
  });

  it('understands pasted dates', () => {
    expect(typeDate('2026-12-14')).toBe('14/12/2026');
    expect(typeDate('14-12-2026')).toBe('14/12/2026');
    expect(typeDate('14.12.2026')).toBe('14/12/2026');
  });

  it('reads only complete, real days, day first', () => {
    expect(parseDateText('14/12/2026')).toBe('2026-12-14');
    expect(parseDateText('1/2/2026')).toBe('2026-02-01');
    expect(parseDateText('14/12/20')).toBe('');
    expect(parseDateText('31/04/2026')).toBe('');
    expect(parseDateText('29/02/2028')).toBe('2028-02-29');
    expect(parseDateText('12/14/2026')).toBe('');
  });

  it('shows a stored date the same way', () => {
    expect(dateText('2026-02-01')).toBe('01/02/2026');
    expect(dateText('')).toBe('');
  });
});
