import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKING_WEEKDAYS } from './policy-defaults.js';
import { countWorkingDays, isWorkingDay, listDatesInRange } from './working-days.js';

const egyptCalendar = {
  workingWeekdays: DEFAULT_WORKING_WEEKDAYS,
  holidays: ['2027-01-07', '2027-01-25'],
};

describe('countWorkingDays', () => {
  it('counts a single working day as one day', () => {
    expect(countWorkingDays('2026-12-20', '2026-12-20', egyptCalendar)).toBe(1);
  });

  it('skips Friday and Saturday', () => {
    // Thu 17 Dec to Sun 20 Dec 2026: Thu + Sun are working days.
    expect(countWorkingDays('2026-12-17', '2026-12-20', egyptCalendar)).toBe(2);
  });

  it('matches the sample requests from the design', () => {
    expect(countWorkingDays('2026-12-22', '2026-12-24', egyptCalendar)).toBe(3);
    expect(countWorkingDays('2026-12-08', '2026-12-09', egyptCalendar)).toBe(2);
  });

  it('skips public holidays', () => {
    // Wed 6 Jan to Thu 7 Jan 2027; 7 Jan is a holiday.
    expect(countWorkingDays('2027-01-06', '2027-01-07', egyptCalendar)).toBe(1);
  });

  it('returns zero for a weekend-only range', () => {
    expect(countWorkingDays('2026-12-18', '2026-12-19', egyptCalendar)).toBe(0);
  });

  it('returns zero when the range is reversed', () => {
    expect(countWorkingDays('2026-12-24', '2026-12-20', egyptCalendar)).toBe(0);
  });

  it('rejects malformed dates', () => {
    expect(() => countWorkingDays('2026-13-01', '2026-12-20', egyptCalendar)).toThrow();
  });
});

describe('isWorkingDay', () => {
  it('treats Monday 14 Dec 2026 as a working day', () => {
    expect(isWorkingDay('2026-12-14', egyptCalendar)).toBe(true);
  });

  it('treats Friday as weekend', () => {
    expect(isWorkingDay('2026-12-18', egyptCalendar)).toBe(false);
  });
});

describe('listDatesInRange', () => {
  it('crosses a month boundary', () => {
    expect(listDatesInRange('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01']);
  });
});
