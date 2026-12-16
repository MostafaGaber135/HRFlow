import { describe, expect, it } from 'vitest';
import {
  formatDateRange,
  formatDays,
  formatDuration,
  formatIsoDate,
  formatMonthYear,
  shiftMonth,
  weekdayName,
} from './calendar-format';

describe('calendar wording', () => {
  it('writes dates, ranges and months as the design does', () => {
    expect(formatIsoDate('2026-12-14', 'en')).toBe('14 Dec 2026');
    expect(formatIsoDate('2026-12-14', 'ar')).toBe('14 ديسمبر 2026');
    expect(formatDateRange('2026-12-08', '2026-12-09', 'en')).toBe('8–9 Dec 2026');
    expect(formatDateRange('2026-12-28', '2027-01-02', 'en')).toBe('28 Dec – 2 Jan 2027');
    expect(formatDateRange('2026-12-20', '2026-12-20', 'ar')).toBe('20 ديسمبر 2026');
    expect(formatMonthYear('2026-12', 'en')).toBe('December 2026');
    expect(weekdayName('2026-12-14', 'ar')).toBe('الاثنين');
  });

  it('counts days with Arabic plural forms', () => {
    expect([1, 2, 3, 11, 100, 103].map((count) => formatDays(count, 'ar'))).toEqual([
      'يوم واحد',
      'يومان',
      '3 أيام',
      '11 يومًا',
      '100 يوم',
      '103 أيام',
    ]);
    expect(formatDays(1, 'en')).toBe('1 day');
  });

  it('writes worked time and moves across years', () => {
    expect(formatDuration(0, 'en')).toBe('0h 00m');
    expect(formatDuration(485, 'ar')).toBe('8 س 05 د');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});
