// Leave request rules for every type and the Art. 125 warnings, on the design's calendar: Sunday to Thursday are
// working days, 20–24 Dec 2026 is a full week, 25–26 a weekend, 7 Jan 2027 a public holiday.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LEAVE_POLICY,
  countLeaveDays,
  findLeaveProblem,
  leaveImpact,
  leaveWarnings,
  ledgerCovers,
  needsDocument,
  splitLeaveDays,
  type LeaveProblem,
  type LeaveRequestContext,
  type LeaveTypeKey,
} from './index.js';

/** What is left of 2026, with 2 days added by 2027. */
const ledger = (left: number) => ({
  years: [
    { year: 2026, credit: 21, used: 21 - left },
    { year: 2027, credit: 2, used: 0 },
  ],
  firstYear: 2026,
  settleWithinYears: 3,
});

const context: LeaveRequestContext = {
  today: '2026-12-14',
  calendar: { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2027-01-07'] },
  policy: DEFAULT_LEAVE_POLICY,
  person: { joinedOn: '2020-01-01', gender: null },
  annual: ledger(3),
  usage: { casualDays: [], childbirthTimes: 0, hajjTimes: 0, maternityTimes: 0 },
};

interface Row {
  name: string;
  type: LeaveTypeKey;
  from: string;
  to: string;
  change?: Partial<LeaveRequestContext>;
  problem: LeaveProblem | null;
}

const withUsage = (usage: Partial<LeaveRequestContext['usage']>) => ({
  usage: { ...context.usage, ...usage },
});

const ROWS: Row[] = [
  // Any type: the past, and periods with no working day.
  { name: 'today is fine', type: 'annual', from: '2026-12-14', to: '2026-12-14', problem: null },
  {
    name: 'yesterday is not',
    type: 'annual',
    from: '2026-12-13',
    to: '2026-12-14',
    problem: 'LEAVE_IN_PAST',
  },
  {
    name: 'only a weekend',
    type: 'annual',
    from: '2026-12-25',
    to: '2026-12-26',
    problem: 'NO_WORKING_DAYS',
  },
  {
    name: 'only a holiday',
    type: 'casual',
    from: '2027-01-07',
    to: '2027-01-09',
    problem: 'NO_WORKING_DAYS',
  },
  // Annual: the balance, weekends and holidays not counted.
  {
    name: 'annual, exactly what is left',
    type: 'annual',
    from: '2026-12-23',
    to: '2026-12-27',
    problem: null,
  },
  {
    name: 'annual, one day more',
    type: 'annual',
    from: '2026-12-20',
    to: '2026-12-23',
    problem: 'INSUFFICIENT_BALANCE',
  },
  // Casual: 2 per request, 7 per year, taken from annual leave.
  { name: 'casual, 2 days', type: 'casual', from: '2026-12-20', to: '2026-12-21', problem: null },
  {
    name: 'casual, 3 days',
    type: 'casual',
    from: '2026-12-20',
    to: '2026-12-22',
    problem: 'CASUAL_TOO_LONG',
  },
  {
    name: 'casual, the 7th day of the year',
    type: 'casual',
    from: '2026-12-20',
    to: '2026-12-20',
    change: withUsage({ casualDays: [{ year: 2026, days: 6 }] }),
    problem: null,
  },
  {
    name: 'casual, the 8th day of the year',
    type: 'casual',
    from: '2026-12-20',
    to: '2026-12-21',
    change: withUsage({ casualDays: [{ year: 2026, days: 6 }] }),
    problem: 'CASUAL_YEAR_LIMIT',
  },
  {
    name: 'casual comes out of annual leave',
    type: 'casual',
    from: '2026-12-20',
    to: '2026-12-21',
    change: { annual: ledger(1) },
    problem: 'INSUFFICIENT_BALANCE',
  },
  // Sick leave may already have begun, two days ago at most unless the company says otherwise.
  { name: 'sick, two days ago', type: 'sick', from: '2026-12-12', to: '2026-12-15', problem: null },
  {
    name: 'sick, three days ago',
    type: 'sick',
    from: '2026-12-11',
    to: '2026-12-15',
    problem: 'LEAVE_IN_PAST',
  },
  {
    name: 'sick, yesterday, in a company that takes it on the first day only',
    type: 'sick',
    from: '2026-12-13',
    to: '2026-12-15',
    change: {
      policy: {
        ...DEFAULT_LEAVE_POLICY,
        notice: { ...DEFAULT_LEAVE_POLICY.notice, sickDaysAfter: 0 },
      },
    },
    problem: 'LEAVE_IN_PAST',
  },
  // Sick and unpaid: no limit here.
  { name: 'sick, long', type: 'sick', from: '2026-12-20', to: '2027-02-20', problem: null },
  { name: 'unpaid, long', type: 'unpaid', from: '2026-12-20', to: '2027-02-20', problem: null },
  // Childbirth day: one day, three times.
  {
    name: 'childbirth, one day',
    type: 'childbirth',
    from: '2026-12-20',
    to: '2026-12-20',
    problem: null,
  },
  {
    name: 'childbirth, two days',
    type: 'childbirth',
    from: '2026-12-20',
    to: '2026-12-21',
    problem: 'CHILDBIRTH_TOO_LONG',
  },
  {
    name: 'childbirth, a fourth time',
    type: 'childbirth',
    from: '2026-12-20',
    to: '2026-12-20',
    change: withUsage({ childbirthTimes: 3 }),
    problem: 'CHILDBIRTH_LIMIT',
  },
  // Exam: ten days' notice.
  {
    name: 'exam, ten days ahead',
    type: 'exam',
    from: '2026-12-24',
    to: '2026-12-24',
    problem: null,
  },
  {
    name: 'exam, nine days ahead',
    type: 'exam',
    from: '2026-12-23',
    to: '2026-12-23',
    problem: 'EXAM_NOTICE',
  },
  // Hajj: five continuous years, once, 30 calendar days.
  { name: 'hajj, 30 days', type: 'hajj', from: '2026-12-20', to: '2027-01-18', problem: null },
  {
    name: 'hajj, 31 days',
    type: 'hajj',
    from: '2026-12-20',
    to: '2027-01-19',
    problem: 'HAJJ_TOO_LONG',
  },
  {
    name: 'hajj, five years on the first day',
    type: 'hajj',
    from: '2026-12-20',
    to: '2026-12-30',
    change: { person: { joinedOn: '2021-12-20', gender: null } },
    problem: null,
  },
  {
    name: 'hajj, a day short of five years',
    type: 'hajj',
    from: '2026-12-20',
    to: '2026-12-30',
    change: { person: { joinedOn: '2021-12-21', gender: null } },
    problem: 'HAJJ_SERVICE',
  },
  {
    name: 'hajj, a second time',
    type: 'hajj',
    from: '2026-12-20',
    to: '2026-12-30',
    change: withUsage({ hajjTimes: 1 }),
    problem: 'HAJJ_LIMIT',
  },
  // Maternity: four months, three times, a female worker's right.
  {
    name: 'maternity, four months',
    type: 'maternity',
    from: '2026-12-20',
    to: '2027-04-19',
    change: { person: { joinedOn: '2020-01-01', gender: 'female' } },
    problem: null,
  },
  {
    name: 'maternity, a day longer',
    type: 'maternity',
    from: '2026-12-20',
    to: '2027-04-20',
    change: { person: { joinedOn: '2020-01-01', gender: 'female' } },
    problem: 'MATERNITY_TOO_LONG',
  },
  {
    name: 'maternity, a fourth time',
    type: 'maternity',
    from: '2026-12-20',
    to: '2027-01-20',
    change: {
      ...withUsage({ maternityTimes: 3 }),
      person: { joinedOn: '2020-01-01', gender: 'female' },
    },
    problem: 'MATERNITY_LIMIT',
  },
  {
    name: 'BUG-E1 maternity, recorded as male',
    type: 'maternity',
    from: '2026-12-20',
    to: '2027-01-20',
    change: { person: { joinedOn: '2020-01-01', gender: 'male' } },
    problem: 'MATERNITY_NOT_ELIGIBLE',
  },
  {
    name: 'BUG-E1 maternity, gender not recorded',
    type: 'maternity',
    from: '2026-12-20',
    to: '2027-01-20',
    problem: 'MATERNITY_GENDER_MISSING',
  },
  // Art. 124: annual and casual leave start after six months of service, or sooner if the company allows it.
  {
    name: 'annual, a day before six months of service',
    type: 'annual',
    from: '2026-12-20',
    to: '2026-12-20',
    change: { person: { joinedOn: '2026-06-21', gender: null } },
    problem: 'SERVICE_TOO_SHORT',
  },
  {
    name: 'annual, on the day six months are reached',
    type: 'annual',
    from: '2026-12-21',
    to: '2026-12-21',
    change: { person: { joinedOn: '2026-06-21', gender: null } },
    problem: null,
  },
  {
    name: 'casual follows annual leave',
    type: 'casual',
    from: '2026-12-20',
    to: '2026-12-20',
    change: { person: { joinedOn: '2026-10-01', gender: null } },
    problem: 'SERVICE_TOO_SHORT',
  },
  {
    name: 'a company that allows leave after three months',
    type: 'annual',
    from: '2026-12-20',
    to: '2026-12-20',
    change: {
      person: { joinedOn: '2026-09-01', gender: null },
      policy: {
        ...DEFAULT_LEAVE_POLICY,
        annual: { ...DEFAULT_LEAVE_POLICY.annual, minServiceMonths: 3 },
      },
    },
    problem: null,
  },
  {
    name: 'sick leave has no waiting time',
    type: 'sick',
    from: '2026-12-20',
    to: '2026-12-20',
    change: { person: { joinedOn: '2026-12-01', gender: null } },
    problem: null,
  },
];
describe('leave request rules', () => {
  it.each(ROWS)('$name', ({ type, from, to, change, problem }) => {
    expect(findLeaveProblem(type, { from, to }, { ...context, ...change })).toBe(problem);
  });

  it('counts maternity and Hajj in calendar days, the rest in working days', () => {
    const week = { from: '2026-12-20', to: '2026-12-26' };
    expect(countLeaveDays('maternity', week, context.calendar)).toBe(7);
    expect(countLeaveDays('hajj', week, context.calendar)).toBe(7);
    expect(countLeaveDays('annual', week, context.calendar)).toBe(5);
  });

  it('asks for a document for sick, maternity and exam leave only', () => {
    expect(['sick', 'maternity', 'exam'].every((type) => needsDocument(type as LeaveTypeKey))).toBe(
      true,
    );
    expect(
      ['annual', 'casual', 'childbirth', 'hajj', 'unpaid'].some((type) =>
        needsDocument(type as LeaveTypeKey),
      ),
    ).toBe(false);
  });
});

describe('a period across two leave years', () => {
  // Tue 29 to Thu 31 Dec 2026 are three working days, Sun 3 to Mon 4 Jan 2027 two.
  const period = { from: '2026-12-29', to: '2027-01-04' };
  const problem = (type: LeaveTypeKey, change: Partial<LeaveRequestContext> = {}) =>
    findLeaveProblem(type, period, { ...context, ...change });

  it('counts each day in its own leave year', () => {
    expect(splitLeaveDays('annual', period, context.calendar, 1)).toEqual([
      { year: 2026, days: 3 },
      { year: 2027, days: 2 },
    ]);
    // A leave year from July holds both ends.
    expect(splitLeaveDays('annual', period, context.calendar, 7)).toEqual([
      { year: 2026, days: 5 },
    ]);
    expect(
      splitLeaveDays('annual', { from: '2027-01-01', to: '2027-01-03' }, context.calendar, 1),
    ).toEqual([{ year: 2027, days: 1 }]);
  });

  it('needs balance in both years', () => {
    expect(problem('annual')).toBeNull();
    expect(problem('annual', { annual: ledger(2) })).toBe('INSUFFICIENT_BALANCE');
    // One day left in 2026 stays usable in 2027.
    expect(ledgerCovers(ledger(4), [{ year: 2027, days: 6 }])).toBe(true);
    expect(ledgerCovers(ledger(4), [{ year: 2027, days: 7 }])).toBe(false);
  });

  it('does not take days a later year already holds', () => {
    const spent = ledger(3);
    const years = spent.years.map((row) => (row.year === 2027 ? { ...row, used: 4 } : row));
    expect(ledgerCovers({ ...spent, years }, [{ year: 2026, days: 1 }])).toBe(true);
    expect(ledgerCovers({ ...spent, years }, [{ year: 2026, days: 2 }])).toBe(false);
  });

  it('checks the casual cap of each year', () => {
    const twoDays = { from: '2026-12-31', to: '2027-01-03' };
    const usage = (year: number, days: number) => ({
      ...context,
      ...withUsage({ casualDays: [{ year, days }] }),
    });
    expect(findLeaveProblem('casual', twoDays, usage(2026, 6))).toBeNull();
    expect(findLeaveProblem('casual', twoDays, usage(2026, 7))).toBe('CASUAL_YEAR_LIMIT');
    expect(findLeaveProblem('casual', twoDays, usage(2027, 7))).toBe('CASUAL_YEAR_LIMIT');
  });

  it('shows the effect on each year, the second one after the first', () => {
    const parts = splitLeaveDays('annual', period, context.calendar, 1);
    expect(leaveImpact('annual', parts, ledger(5), [], context.policy)).toEqual([
      { year: 2026, before: 5, after: 2, casual: null },
      { year: 2027, before: 4, after: 2, casual: null },
    ]);
    expect(leaveImpact('sick', parts, ledger(5), [], context.policy)).toEqual([]);
  });
});

describe('Art. 125 warnings', () => {
  const record = { takenDays: 15, longestBlock: 6, entitlementDays: 21, toSettle: 0 };

  it.each([
    ['nothing to say', {}, []],
    ['fewer than 15 days taken', { takenDays: 14 }, ['TAKEN_BELOW_MINIMUM']],
    ['no six-day block', { longestBlock: 5 }, ['NO_CONSECUTIVE_BLOCK']],
    ['days to settle', { toSettle: 2 }, ['BALANCE_TO_SETTLE']],
    ['not owed 15 days this year', { takenDays: 0, longestBlock: 0, entitlementDays: 8 }, []],
  ])('%s', (_name, change, warnings) => {
    expect(leaveWarnings({ ...record, ...change })).toEqual(warnings);
  });
});
