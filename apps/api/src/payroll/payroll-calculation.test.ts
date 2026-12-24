// Every rule of the calculation on plain facts, beginning with the worked example the owner approved.
import { DEFAULT_PAYROLL_SETTINGS, type PayrollDay, type PayslipLine } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { calculatePay, dailyDivisor, type PayFacts } from './payroll-calculation.js';

const OCTOBER = { from: '2026-10-01', to: '2026-10-31' };
const CALENDAR = { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2026-10-06'] };
const pounds = (amount: number) => Math.round(amount * 100);

function day(date: string, overrides: Partial<PayrollDay> = {}): PayrollDay {
  return {
    date,
    reason: 'absent',
    outcome: 'deducted',
    percent: 100,
    minutesLate: 0,
    leaveType: null,
    request: null,
    ...overrides,
  };
}

function facts(overrides: Partial<PayFacts> = {}): PayFacts {
  return {
    month: OCTOBER,
    employed: OCTOBER,
    salaries: [{ startsOn: '2026-01-01', amountPiasters: pounds(12_000) }],
    items: [],
    settings: DEFAULT_PAYROLL_SETTINGS,
    calendar: CALENDAR,
    workMinutes: 480,
    days: [],
    taxPiasters: null,
    insurancePiasters: null,
    adjustments: [],
    ...overrides,
  };
}

const amounts = (lines: readonly PayslipLine[]) =>
  lines.map(({ kind, amountPiasters }) => [kind, amountPiasters]);

describe('the worked example of October 2026', () => {
  it('comes to 11,150.00 pounds, line by line', () => {
    const result = calculatePay(
      facts({
        employed: { from: '2026-10-05', to: '2026-10-31' },
        salaries: [
          { startsOn: '2026-10-05', amountPiasters: pounds(12_000) },
          { startsOn: '2026-10-16', amountPiasters: pounds(15_000) },
        ],
        items: [
          {
            kind: 'allowance',
            name: 'Transport',
            amountPiasters: pounds(1_550),
            startsOn: '2026-10-05',
            endsOn: null,
          },
        ],
        days: [
          day('2026-10-12'),
          day('2026-10-22', { reason: 'unpaidLeave' }),
          day('2026-10-25', { reason: 'unpaidLeave' }),
        ],
        taxPiasters: pounds(300),
        insurancePiasters: pounds(500),
      }),
    );
    expect(amounts(result.lines)).toEqual([
      ['base', pounds(4_258.06)],
      ['base', pounds(7_741.94)],
      ['allowance', pounds(1_350)],
      ['absence', -pounds(400)],
      ['unpaidLeave', -pounds(1_000)],
      ['tax', -pounds(300)],
      ['insurance', -pounds(500)],
    ]);
    expect(result).toMatchObject({
      grossPiasters: pounds(13_350),
      deductionsPiasters: pounds(2_200),
      netPiasters: pounds(11_150),
      shortfallPiasters: 0,
      salaryPiasters: pounds(15_000),
      warnings: [],
    });
    expect(result.lines[0]?.details).toMatchObject({ days: 11, divisor: 31 });
    expect(result.lines[4]?.details).toMatchObject({ hundredthsOfDay: 200, divisor: 30 });
  });
});

describe('month boundaries', () => {
  it.each([
    ['28 days', '2027-02-01', '2027-02-28'],
    ['30 days', '2026-11-01', '2026-11-30'],
    ['31 days', '2026-12-01', '2026-12-31'],
  ])('a full month of %s pays exactly the salary', (_name, from, to) => {
    const month = { from, to };
    const { netPiasters } = calculatePay(facts({ month, employed: month }));
    expect(netPiasters).toBe(pounds(12_000));
  });

  it('joined on the last day and left on the first day each pay one day', () => {
    const joined = calculatePay(facts({ employed: { from: '2026-10-31', to: '2026-10-31' } }));
    const left = calculatePay(facts({ employed: { from: '2026-10-01', to: '2026-10-01' } }));
    expect(joined.netPiasters).toBe(pounds(387.1));
    expect(left.netPiasters).toBe(pounds(387.1));
  });

  it('a salary from the first of next month changes nothing in this one', () => {
    const { netPiasters } = calculatePay(
      facts({
        salaries: [
          { startsOn: '2026-01-01', amountPiasters: pounds(12_000) },
          { startsOn: '2026-11-01', amountPiasters: pounds(99_000) },
        ],
      }),
    );
    expect(netPiasters).toBe(pounds(12_000));
  });

  it('pays only from the first salary on, with a warning', () => {
    const result = calculatePay(
      facts({ salaries: [{ startsOn: '2026-10-16', amountPiasters: pounds(3_100) }] }),
    );
    expect(result.netPiasters).toBe(pounds(1_600));
    expect(result.warnings).toEqual(['salaryStartsLater']);
  });
});

describe('monthly allowances and deductions', () => {
  it('count for the days between their dates', () => {
    const { lines } = calculatePay(
      facts({
        items: [
          {
            kind: 'allowance',
            name: 'Phone',
            amountPiasters: pounds(310),
            startsOn: '2026-10-22',
            endsOn: null,
          },
          {
            kind: 'deduction',
            name: 'Club',
            amountPiasters: pounds(310),
            startsOn: '2026-01-01',
            endsOn: '2026-10-10',
          },
          {
            kind: 'allowance',
            name: 'Old',
            amountPiasters: pounds(310),
            startsOn: '2026-01-01',
            endsOn: '2026-09-30',
          },
          {
            kind: 'allowance',
            name: 'Next',
            amountPiasters: pounds(310),
            startsOn: '2026-11-01',
            endsOn: null,
          },
        ],
      }),
    );
    expect(amounts(lines).slice(1)).toEqual([
      ['allowance', pounds(100)],
      ['recurringDeduction', -pounds(100)],
    ]);
  });
});

describe('deducted days', () => {
  it('divide by 30, by the days of the month or by its working days', () => {
    expect(dailyDivisor('thirty', OCTOBER, CALENDAR)).toBe(30);
    expect(dailyDivisor('calendar', OCTOBER, CALENDAR)).toBe(31);
    // 31 days, 10 Fridays and Saturdays, one holiday.
    expect(dailyDivisor('working', OCTOBER, CALENDAR)).toBe(20);
  });

  it('are rounded once per line, not once per day', () => {
    const { lines } = calculatePay(
      facts({
        salaries: [{ startsOn: '2026-01-01', amountPiasters: pounds(10_000) }],
        days: [day('2026-10-12'), day('2026-10-13'), day('2026-10-14')],
      }),
    );
    expect(lines[1]).toMatchObject({ kind: 'absence', amountPiasters: -pounds(1_000) });
  });

  it.each(['waived', 'undecided', 'kept'] as const)('take nothing off while %s', (outcome) => {
    const { netPiasters } = calculatePay(facts({ days: [day('2026-10-12', { outcome })] }));
    expect(netPiasters).toBe(pounds(12_000));
  });

  it('never take more than the salary of the days employed', () => {
    const result = calculatePay(
      facts({
        employed: { from: '2026-10-28', to: '2026-10-29' },
        settings: { ...DEFAULT_PAYROLL_SETTINGS, dailyRate: 'working' },
        days: [day('2026-10-28'), day('2026-10-29')],
      }),
    );
    expect(result.lines.at(-1)?.kind).toBe('deductionCap');
    expect(result).toMatchObject({ netPiasters: 0, shortfallPiasters: 0 });
    expect(result.warnings).toEqual(['noPaidDays', 'deductionsCapped']);
  });

  it('warn when the whole month was unpaid, and leave the rest of the salary to the owner', () => {
    const working = Array.from(
      { length: 31 },
      (_, index) => `2026-10-${String(index + 1).padStart(2, '0')}`,
    )
      .filter((date) => ![5, 6].includes(new Date(date).getUTCDay()) && date !== '2026-10-06')
      .map((date) => day(date));
    const result = calculatePay(facts({ days: working }));
    expect(working).toHaveLength(20);
    expect(result.netPiasters).toBe(pounds(4_000));
    expect(result.warnings).toEqual(['noPaidDays']);
  });
});

describe('lateness', () => {
  it('by the minute divides the day by the length of the working day', () => {
    const { lines } = calculatePay(
      facts({ days: [day('2026-10-12', { reason: 'late', percent: 0, minutesLate: 48 })] }),
    );
    expect(lines[1]).toMatchObject({
      kind: 'lateness',
      amountPiasters: -pounds(40),
      details: { minutes: 48, workMinutes: 480 },
    });
  });

  it('takes a quarter of a day for each late day', () => {
    const late = { reason: 'late' as const, percent: 25, minutesLate: 48 };
    const { lines } = calculatePay(
      facts({ days: [day('2026-10-12', late), day('2026-10-13', late)] }),
    );
    expect(lines[1]?.amountPiasters).toBe(-pounds(200));
  });
});

describe('net pay', () => {
  it('is zero with the missing amount and a warning when deductions exceed the pay', () => {
    const result = calculatePay(facts({ taxPiasters: pounds(12_500) }));
    expect(result).toMatchObject({
      netPiasters: 0,
      shortfallPiasters: pounds(500),
      warnings: ['netBelowZero'],
    });
  });

  it('adds and takes off adjustments with their reasons', () => {
    const { lines, netPiasters } = calculatePay(
      facts({
        adjustments: [
          { amountPiasters: pounds(250), reason: 'Bonus' },
          { amountPiasters: -pounds(50), reason: 'Paid twice' },
        ],
      }),
    );
    expect(lines.slice(1).map((line) => line.details.reason)).toEqual(['Bonus', 'Paid twice']);
    expect(netPiasters).toBe(pounds(12_200));
  });

  it.each([
    [pounds(100.49), pounds(100), -49],
    [pounds(100.5), pounds(101), 50],
  ])('rounds %i piasters to a pound on its own line', (salary, net, difference) => {
    const result = calculatePay(
      facts({
        salaries: [{ startsOn: '2026-01-01', amountPiasters: salary }],
        settings: { ...DEFAULT_PAYROLL_SETTINGS, rounding: 'pound' },
      }),
    );
    expect(result.netPiasters).toBe(net);
    expect(result.lines.at(-1)).toMatchObject({ kind: 'rounding', amountPiasters: difference });
  });
});
