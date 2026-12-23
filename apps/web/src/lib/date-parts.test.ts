import { describe, expect, it } from 'vitest';
import { clampDate, NO_DATE, splitDate, yearChoices } from './date-parts';

describe('date parts', () => {
  it('splits a stored date', () => {
    expect(splitDate('2026-12-14')).toEqual({ day: 14, month: 12, year: 2026 });
    expect(splitDate('')).toEqual(NO_DATE);
    expect(splitDate('14/12/2026')).toEqual(NO_DATE);
  });

  it('moves a date into the allowed range', () => {
    expect(clampDate('2026-12-01', '2026-12-14')).toBe('2026-12-14');
    expect(clampDate('2028-01-01', undefined, '2027-12-31')).toBe('2027-12-31');
    expect(clampDate('2026-12-20', '2026-12-14', '2027-12-31')).toBe('2026-12-20');
  });

  it('offers the years of the range, plus the current one', () => {
    expect(yearChoices({ min: '2026-12-14', max: '2027-12-31', value: NO_DATE }, 0, 0)).toEqual([
      2026, 2027,
    ]);
    const old = { day: 1, month: 1, year: 1999 };
    expect(yearChoices({ value: old }, 2020, 2021)).toEqual([1999, 2020, 2021]);
  });
});
