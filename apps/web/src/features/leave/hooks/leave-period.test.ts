// The range picker's click rules, the balance a period is charged to, and the rules checked before sending.
import { DEFAULT_LEAVE_POLICY, type LeaveFormOptions } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import {
  balanceFor,
  casualUsedFor,
  canPickDay,
  documentRule,
  periodDays,
  periodImpact,
  periodParts,
  periodProblem,
  pickDay,
} from './leave-period';

const annual = (year: number, remainingDays: number) =>
  ({ type: 'annual', year, totalDays: 21, usedDays: 21 - remainingDays, remainingDays }) as const;
const options: LeaveFormOptions = {
  today: '2026-12-14',
  calendar: { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2027-01-07'] },
  policy: DEFAULT_LEAVE_POLICY,
  joinedOn: '2020-01-01',
  gender: null,
  annual: {
    years: [
      { year: 2026, credit: 21, used: 7 },
      { year: 2027, credit: 21, used: 14 },
    ],
    firstYear: 2026,
    settleWithinYears: 3,
  },
  balances: [
    annual(2026, 14),
    annual(2027, 21),
    { type: 'sick', year: 2026, totalDays: null, usedDays: 0, remainingDays: null },
  ],
  usage: {
    casualDays: [{ year: 2026, days: 6 }],
    childbirthTimes: 0,
    hajjTimes: 0,
    maternityTimes: 0,
  },
  warnings: [],
  toSettle: 0,
  approver: { kind: 'admins', person: null },
  attachmentsAllowed: false,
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
  it('offers working days from today to the end of the next leave year', () => {
    expect(canPickDay('2026-12-14', 'annual', options)).toBe(true);
    expect(canPickDay('2026-12-13', 'annual', options)).toBe(false);
    expect(canPickDay('2026-12-18', 'annual', options)).toBe(false);
    expect(canPickDay('2027-01-07', 'annual', options)).toBe(false);
    expect(canPickDay('2028-01-03', 'annual', options)).toBe(false);
  });
  it('offers any day for leave counted in calendar days', () => {
    expect(canPickDay('2026-12-18', 'maternity', options)).toBe(true);
    expect(periodDays('hajj', { from: '2026-12-17', to: '2026-12-20' }, options)).toBe(4);
  });
  it('counts working days and charges the starting leave year', () => {
    expect(periodDays('annual', EMPTY, options)).toBe(0);
    expect(periodDays('annual', { from: '2026-12-24', to: '2026-12-28' }, options)).toBe(3);
    const nextYear = { from: '2027-01-03', to: '2027-01-03' };
    expect(balanceFor('annual', nextYear, options)?.year).toBe(2027);
    expect(balanceFor('annual', EMPTY, options)?.year).toBe(2026);
    expect(balanceFor('sick', EMPTY, options)).toBeUndefined();
    expect(balanceFor('unpaid', EMPTY, options)).toBeUndefined();
  });
});

describe('a period across two leave years', () => {
  it('takes each day from its own year', () => {
    // Tue 29 to Thu 31 Dec 2026, then Sun 3 and Mon 4 Jan 2027.
    const period = { from: '2026-12-29', to: '2027-01-04' };
    expect(periodParts('annual', period, options)).toEqual([
      { year: 2026, days: 3 },
      { year: 2027, days: 2 },
    ]);
    expect(periodImpact('annual', period, options)).toEqual([
      { year: 2026, before: 14, after: 11, casual: null },
      { year: 2027, before: 18, after: 16, casual: null },
    ]);
  });
});

describe('rules before sending', () => {
  it.each([
    ['annual', '2026-12-15', '2027-01-31', 'INSUFFICIENT_BALANCE'],
    ['casual', '2026-12-15', '2026-12-17', 'CASUAL_TOO_LONG'],
    ['casual', '2026-12-15', '2026-12-16', 'CASUAL_YEAR_LIMIT'],
    ['casual', '2027-01-03', '2027-01-04', null],
    ['exam', '2026-12-20', '2026-12-20', 'EXAM_NOTICE'],
    ['childbirth', '2026-12-15', '2026-12-16', 'CHILDBIRTH_TOO_LONG'],
    ['annual', '2026-12-13', '2026-12-15', 'LEAVE_IN_PAST'],
    // Sick leave may be asked for after it starts, two days back unless the company says otherwise.
    ['sick', '2026-12-13', '2026-12-15', null],
    ['sick', '2026-12-11', '2026-12-15', 'LEAVE_IN_PAST'],
    ['hajj', '2027-01-01', '2027-02-15', 'HAJJ_TOO_LONG'],
    ['maternity', '2027-01-01', '2027-02-15', 'MATERNITY_GENDER_MISSING'],
  ] as const)('%s from %s to %s: %s', (type, from, to, problem) => {
    expect(periodProblem(type, { from, to }, options)).toBe(problem);
  });

  it('asks for a document on sick, maternity and exam leave, even with files off', () => {
    expect(documentRule('sick', options)).toEqual({ allowed: true, required: true });
    expect(documentRule('exam', options)).toEqual({ allowed: true, required: true });
    expect(documentRule('annual', options)).toEqual({ allowed: false, required: false });
  });
});

describe('casualUsedFor', () => {
  it('counts this leave year’s casual days only for a period that starts in it', () => {
    expect(casualUsedFor(EMPTY, options)).toBe(6);
    expect(casualUsedFor({ from: '2026-12-20', to: '2026-12-20' }, options)).toBe(6);
    // Across the year boundary the next leave year starts with no casual days taken.
    expect(casualUsedFor({ from: '2027-01-03', to: '2027-01-03' }, options)).toBe(0);
  });
  it('refuses casual leave once this year’s days are used, but not in the next year', () => {
    const full = { ...options, usage: { ...options.usage, casualDays: [{ year: 2026, days: 7 }] } };
    expect(periodProblem('casual', { from: '2026-12-20', to: '2026-12-20' }, full)).toBe(
      'CASUAL_YEAR_LIMIT',
    );
    expect(periodProblem('casual', { from: '2027-01-03', to: '2027-01-03' }, full)).toBeNull();
  });
  it('skips the company holidays in the day count', () => {
    // 2027-01-07 (Thursday) is a holiday: Sunday 3 to Thursday 7 January is four working days.
    expect(periodDays('annual', { from: '2027-01-03', to: '2027-01-07' }, options)).toBe(4);
  });
});
