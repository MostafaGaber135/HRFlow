// Which days count against pay: every leave and attendance case on one working week, Sunday 11 to Thursday 15 October
// 2026, with the weekend before it.
import {
  DEFAULT_PAYROLL_SETTINGS,
  listDatesInRange,
  type LeaveTypeKey,
  type PayrollSettings,
} from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import {
  findMonthDays,
  type MonthFacts,
  type MonthRecord,
  type MonthRequest,
} from './payroll-days.js';

const MONDAY = '2026-10-12';

function request(overrides: Partial<MonthRequest> = {}): MonthRequest {
  return {
    ...{ id: 'request', code: 'R-1', type: 'annual', status: 'approved' },
    ...{ from: MONDAY, to: MONDAY, lateNotice: false, covered: true },
    ...overrides,
  };
}

const record = (date: string, overrides: Partial<MonthRecord> = {}): MonthRecord => ({
  ...{ date, status: 'present', minutesLate: 0, workedOnDayOff: false },
  ...overrides,
});

/** Present on every working day but Monday the 12th, unless a test says otherwise. */
function month(overrides: Partial<MonthFacts> = {}) {
  return findMonthDays({
    dates: listDatesInRange('2026-10-09', '2026-10-15'),
    today: '2026-11-01',
    trackedFrom: '2026-01-01',
    calendar: { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2026-10-14'] },
    records: ['2026-10-11', '2026-10-13', '2026-10-15'].map((date) => record(date)),
    requests: [],
    settings: DEFAULT_PAYROLL_SETTINGS,
    ...overrides,
  });
}

const found = (overrides: Partial<MonthFacts>) =>
  month(overrides).days.map(({ date, reason, outcome, percent }) => [
    date,
    reason,
    outcome,
    percent,
  ]);
const pay = (settings: Partial<PayrollSettings>) => ({ ...DEFAULT_PAYROLL_SETTINGS, ...settings });

describe('days without leave', () => {
  it('counts work on a weekend or a holiday in the days worked, as Home does', () => {
    const working = ['2026-10-11', '2026-10-12', '2026-10-13', '2026-10-15'].map((d) => record(d));
    const daysOff = [
      record('2026-10-10', { workedOnDayOff: true }),
      record('2026-10-14', { workedOnDayOff: true, status: 'late' }),
    ];
    const { days, summary } = month({ records: [...working, ...daysOff] });
    expect(summary).toMatchObject({ attended: 6, daysOffWorked: 2, absent: 0 });
    expect(days).toEqual([]);
  });

  it('deduct an absence, and never a weekend or a holiday', () => {
    expect(found({})).toEqual([[MONDAY, 'absent', 'deducted', 100]]);
    expect(month().deductedHundredths).toBe(100);
  });

  it('deduct nothing before attendance started, for today, or for people who do not check in', () => {
    expect(found({ trackedFrom: '2026-10-13' })).toEqual([]);
    expect(found({ today: MONDAY })).toEqual([]);
    expect(found({ trackedFrom: null })).toEqual([]);
  });
});

describe('approved leave', () => {
  const PAID: LeaveTypeKey[] = [
    'annual',
    'casual',
    'sick',
    'maternity',
    'childbirth',
    'exam',
    'hajj',
  ];
  it.each(PAID)('%s is never deducted, even when it was requested late', (type) => {
    expect(found({ requests: [request({ type, lateNotice: true })] })).toEqual([]);
  });

  it('wins over a day stored as absent', () => {
    const records = [record(MONDAY, { status: 'absent' })];
    const { days, summary } = month({
      dates: [MONDAY],
      records,
      requests: [request()],
    });
    expect(days).toEqual([]);
    expect(summary).toMatchObject({ leave: 1, absent: 0 });
  });

  it('unpaid leave is deducted on working days only', () => {
    const requests = [request({ type: 'unpaid', from: '2026-10-09', to: '2026-10-15' })];
    expect(found({ requests, records: [] }).map(([date]) => date)).toEqual([
      '2026-10-11',
      MONDAY,
      '2026-10-13',
      '2026-10-15',
    ]);
  });

  it('a day worked during unpaid leave is paid', () => {
    const requests = [request({ type: 'unpaid' })];
    expect(found({ requests, records: [record(MONDAY)], dates: [MONDAY] })).toEqual([]);
  });

  it('sick and maternity leave lose only the part the company does not pay', () => {
    const settings = pay({ sickPayPercent: 75, maternityPayPercent: 0 });
    expect(found({ settings, requests: [request({ type: 'sick' })] })).toEqual([
      [MONDAY, 'sickLeave', 'deducted', 25],
    ]);
    expect(found({ settings, requests: [request({ type: 'maternity' })] })).toEqual([
      [MONDAY, 'maternityLeave', 'deducted', 100],
    ]);
  });
});

describe('pending leave', () => {
  const pending = (overrides: Partial<MonthRequest> = {}) => ({
    requests: [request({ status: 'pending', ...overrides })],
  });

  it('sent in time and covered is not deducted, and says so', () => {
    expect(found(pending())).toEqual([[MONDAY, 'pendingOnTime', 'kept', 0]]);
    expect(month(pending()).summary.absent).toBe(0);
  });

  it('sent in time cannot be deducted by a decision either', () => {
    const decisions = new Map([[MONDAY, 'deduct' as const]]);
    expect(found({ ...pending(), decisions })).toEqual([[MONDAY, 'pendingOnTime', 'kept', 0]]);
  });

  it.each([
    ['pendingLate', { lateNotice: true }],
    ['pendingNoBalance', { covered: false }],
  ] as const)('%s waits for the owner and is deducted only when chosen', (reason, overrides) => {
    expect(found(pending(overrides))).toEqual([[MONDAY, reason, 'undecided', 100]]);
    expect(month(pending(overrides)).deductedHundredths).toBe(0);
    for (const [choice, outcome] of [
      ['deduct', 'deducted'],
      ['waive', 'waived'],
    ] as const)
      expect(found({ ...pending(overrides), decisions: new Map([[MONDAY, choice]]) })).toEqual([
        [MONDAY, reason, outcome, 100],
      ]);
  });

  it('unpaid leave is deducted while it waits', () => {
    expect(found(pending({ type: 'unpaid' }))).toEqual([[MONDAY, 'unpaidLeave', 'deducted', 100]]);
  });
});

describe('rejected leave', () => {
  const requests = [request({ status: 'rejected' })];

  it('is deducted when the person was absent, and not when they came', () => {
    expect(found({ requests })).toEqual([[MONDAY, 'rejectedLeave', 'deducted', 100]]);
    expect(found({ requests, records: [record(MONDAY)], dates: [MONDAY] })).toEqual([]);
  });

  it('can be waived', () => {
    const { days, deductedHundredths } = month({
      requests,
      decisions: new Map([[MONDAY, 'waive']]),
    });
    expect([days[0]?.outcome, deductedHundredths]).toEqual(['waived', 0]);
  });
});

describe('lateness', () => {
  const records = [record(MONDAY, { status: 'late', minutesLate: 40 })];

  it('is counted but not deducted by default', () => {
    const { days, summary } = month({ dates: [MONDAY], records });
    expect(days).toEqual([]);
    expect(summary).toMatchObject({ attended: 1, late: 1, minutesLate: 40 });
  });

  it.each([
    ['minutes', 0],
    ['quarterDay', 25],
    ['halfDay', 50],
  ] as const)('with the "%s" rule is listed by date', (lateness, percent) => {
    expect(found({ dates: [MONDAY], records, settings: pay({ lateness }) })).toEqual([
      [MONDAY, 'late', 'deducted', percent],
    ]);
  });
});
