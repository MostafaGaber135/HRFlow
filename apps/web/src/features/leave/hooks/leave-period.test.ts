// The range picker's click rules and the balance a period is charged to.
import type { LeaveFormOptions } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { balanceFor, canPickDay, periodDays, pickDay } from './leave-period';

const balance = (year: number, remainingDays: number) =>
  ({ type: 'annual', year, totalDays: 21, usedDays: 21 - remainingDays, remainingDays }) as const;
const options: LeaveFormOptions = {
  today: '2026-12-14',
  calendar: { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2027-01-07'] },
  balances: [balance(2026, 14), balance(2027, 21)],
  approver: null,
  attachmentsAllowed: true,
  attachmentRequiredTypes: [],
};
const EMPTY = { from: '', to: '' } as const;

describe('pickDay', () => {
  it('starts, ends and restarts a period', () => {
    const start = pickDay(EMPTY, '2026-12-20');
    expect(start).toEqual({ from: '2026-12-20', to: '2026-12-20' });
    const full = pickDay(start, '2026-12-22');
    expect(full).toEqual({ from: '2026-12-20', to: '2026-12-22' });
    expect(pickDay(full, '2026-12-21')).toEqual({ from: '2026-12-21', to: '2026-12-21' });
  });
  it('restarts when an earlier day is clicked', () => {
    const start = pickDay(EMPTY, '2026-12-20');
    expect(pickDay(start, '2026-12-16')).toEqual({ from: '2026-12-16', to: '2026-12-16' });
  });
});

describe('period', () => {
  it('offers working days from today to the end of next year', () => {
    expect(canPickDay('2026-12-14', options)).toBe(true);
    expect(canPickDay('2026-12-13', options)).toBe(false);
    expect(canPickDay('2026-12-18', options)).toBe(false);
    expect(canPickDay('2027-01-07', options)).toBe(false);
    expect(canPickDay('2028-01-03', options)).toBe(false);
  });
  it('counts working days and charges the starting year', () => {
    expect(periodDays(EMPTY, options)).toBe(0);
    expect(periodDays({ from: '2026-12-24', to: '2026-12-28' }, options)).toBe(3);
    expect(balanceFor('annual', { from: '2027-01-03', to: '2027-01-03' }, options)?.year).toBe(
      2027,
    );
    expect(balanceFor('annual', EMPTY, options)?.year).toBe(2026);
    expect(balanceFor('unpaid', EMPTY, options)).toBeUndefined();
  });
});
