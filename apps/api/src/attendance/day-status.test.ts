import { describe, expect, it } from 'vitest';
import { isInAnyRange, resolveDayStatus, type DayFacts } from './day-status.js';

const CALENDAR = { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2027-01-07'] };
const BASE: DayFacts = {
  date: '2026-12-13',
  today: '2026-12-14',
  joinedOn: '2023-03-12',
  recordStatus: null,
  onApprovedLeave: false,
  calendar: CALENDAR,
};

describe('resolveDayStatus', () => {
  it('uses the stored record first', () => {
    expect(resolveDayStatus({ ...BASE, recordStatus: 'late', onApprovedLeave: true })).toBe('late');
  });

  it('shows an approved leave on a working day instead of absence', () => {
    expect(resolveDayStatus({ ...BASE, onApprovedLeave: true })).toBe('leave');
  });

  it('shows a weekend or holiday inside a leave as the day off it is, not as leave', () => {
    expect(resolveDayStatus({ ...BASE, date: '2026-12-11', onApprovedLeave: true })).toBe(
      'weekend',
    );
    const holiday = { ...BASE, date: '2027-01-07', today: '2027-01-07', onApprovedLeave: true };
    expect(resolveDayStatus(holiday)).toBe('holiday');
  });

  it('marks Friday and Saturday as weekend and public holidays as holiday', () => {
    expect(resolveDayStatus({ ...BASE, date: '2026-12-11' })).toBe('weekend');
    expect(resolveDayStatus({ ...BASE, date: '2027-01-07', today: '2027-02-01' })).toBe('holiday');
  });

  it('counts a past working day with nothing as absent', () => {
    expect(resolveDayStatus(BASE)).toBe('absent');
  });

  it('leaves today, the future and days before hiring as none', () => {
    expect(resolveDayStatus({ ...BASE, date: '2026-12-14' })).toBe('none');
    expect(resolveDayStatus({ ...BASE, date: '2026-12-15' })).toBe('none');
    expect(resolveDayStatus({ ...BASE, joinedOn: '2026-12-14' })).toBe('none');
  });
});

describe('isInAnyRange', () => {
  it('includes both ends', () => {
    const ranges = [{ from: '2026-12-08', to: '2026-12-09' }];
    expect(isInAnyRange('2026-12-08', ranges)).toBe(true);
    expect(isInAnyRange('2026-12-09', ranges)).toBe(true);
    expect(isInAnyRange('2026-12-10', ranges)).toBe(false);
  });
});
