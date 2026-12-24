// Works out one payslip from plain facts, in whole piasters. Pure: the monthly run, the tests and nothing else decide
// an amount. Pay for part of a month: amount × days employed ÷ days of the month. A deducted day: salary on that day ÷
// the company's divisor. Each line is rounded once, and carries the numbers it came from.
import {
  divideRounded,
  isWorkingDay,
  listDatesInRange,
  type DailyRateMethod,
  type IsoDate,
  type PayrollDay,
  type PayrollSettings,
  type PayrollWarning,
  type PayslipLine,
  type PayslipLineKind,
  type WorkCalendar,
} from '@hrflow/shared';

export interface DateSpan {
  from: IsoDate;
  to: IsoDate;
}

export interface PayFacts {
  /** The whole month, and the part of it the person was employed (both days included). */
  month: DateSpan;
  employed: DateSpan;
  salaries: readonly { startsOn: IsoDate; amountPiasters: number }[];
  items: readonly {
    kind: 'allowance' | 'deduction';
    name: string;
    amountPiasters: number;
    startsOn: IsoDate;
    endsOn: IsoDate | null;
  }[];
  settings: PayrollSettings;
  calendar: WorkCalendar;
  /** Length of the working day, for lateness by the minute. */
  workMinutes: number;
  days: readonly PayrollDay[];
  taxPiasters: number | null;
  insurancePiasters: number | null;
  adjustments: readonly { amountPiasters: number; reason: string }[];
}

export interface PayResult {
  lines: PayslipLine[];
  grossPiasters: number;
  deductionsPiasters: number;
  netPiasters: number;
  shortfallPiasters: number;
  salaryPiasters: number;
  warnings: PayrollWarning[];
}

const HUNDRED = 100;
const THIRTY_DAYS = 30;
const PIASTERS_IN_POUND = 100;

const daysIn = ({ from, to }: DateSpan) => listDatesInRange(from, to).length;
const earlier = (a: IsoDate, b: IsoDate) => (a < b ? a : b);
const later = (a: IsoDate, b: IsoDate) => (a > b ? a : b);
const total = (lines: readonly PayslipLine[]) =>
  lines.reduce((sum, line) => sum + line.amountPiasters, 0);

/** The salary in force on a day: the latest one that has started. */
export function salaryOn(salaries: PayFacts['salaries'], date: IsoDate): number | null {
  const started = salaries.filter((salary) => salary.startsOn <= date);
  const [latest] = started.sort((a, b) => (a.startsOn < b.startsOn ? 1 : -1));
  return latest?.amountPiasters ?? null;
}

/** What a monthly salary is divided by to get one day's pay. */
export function dailyDivisor(
  method: DailyRateMethod,
  month: DateSpan,
  calendar: WorkCalendar,
): number {
  if (method === 'thirty') return THIRTY_DAYS;
  const dates = listDatesInRange(month.from, month.to);
  if (method === 'calendar') return dates.length;
  return dates.filter((date) => isWorkingDay(date, calendar)).length || THIRTY_DAYS;
}

/** Runs of days on one salary, inside the days employed. */
function salarySpans({ salaries, employed }: PayFacts): (DateSpan & { salary: number })[] {
  const spans: (DateSpan & { salary: number })[] = [];
  for (const date of listDatesInRange(employed.from, employed.to)) {
    const salary = salaryOn(salaries, date);
    if (salary === null) continue;
    const last = spans.at(-1);
    if (last?.salary === salary) last.to = date;
    else spans.push({ from: date, to: date, salary });
  }
  return spans;
}

function partOfMonth(
  kind: PayslipLineKind,
  monthlyPiasters: number,
  span: DateSpan,
  monthDays: number,
  name?: string,
): PayslipLine {
  const days = daysIn(span);
  const amount = divideRounded(BigInt(monthlyPiasters) * BigInt(days), monthDays);
  return {
    kind,
    amountPiasters: kind === 'recurringDeduction' ? -amount : amount,
    details: {
      monthlyPiasters,
      from: span.from,
      to: span.to,
      days,
      divisor: monthDays,
      ...(name ? { name } : {}),
    },
  };
}

function itemLines({ items, employed }: PayFacts, kind: 'allowance' | 'deduction', length: number) {
  return items.flatMap((item) => {
    if (item.kind !== kind) return [];
    const span = {
      from: later(item.startsOn, employed.from),
      to: earlier(item.endsOn ?? employed.to, employed.to),
    };
    if (span.to < span.from) return [];
    const lineKind = kind === 'allowance' ? 'allowance' : 'recurringDeduction';
    return [partOfMonth(lineKind, item.amountPiasters, span, length, item.name)];
  });
}

const DAY_LINE: Record<PayrollDay['reason'], PayslipLineKind> = {
  absent: 'absence',
  rejectedLeave: 'absence',
  pendingLate: 'absence',
  pendingNoBalance: 'absence',
  pendingOnTime: 'absence',
  unpaidLeave: 'unpaidLeave',
  sickLeave: 'sickLeave',
  maternityLeave: 'maternityLeave',
  late: 'lateness',
};
const DAY_LINE_ORDER = ['absence', 'unpaidLeave', 'sickLeave', 'maternityLeave', 'lateness'];

interface DayGroup {
  kind: PayslipLineKind;
  salary: number;
  hundredths: number;
  minutes: number;
}

/** Deducted days on the same salary for the same reason become one line, rounded once. */
function dayLines(facts: PayFacts): PayslipLine[] {
  const groups = new Map<string, DayGroup>();
  for (const day of facts.days) {
    const salary = salaryOn(facts.salaries, day.date);
    if (day.outcome !== 'deducted' || salary === null) continue;
    const kind = DAY_LINE[day.reason];
    const key = `${kind}:${String(salary)}`;
    const group = groups.get(key) ?? { kind, salary, hundredths: 0, minutes: 0 };
    group.hundredths += day.percent;
    if (day.percent === 0) group.minutes += Math.min(day.minutesLate, facts.workMinutes);
    groups.set(key, group);
  }
  const divisor = dailyDivisor(facts.settings.dailyRate, facts.month, facts.calendar);
  return [...groups.values()]
    .sort((a, b) => DAY_LINE_ORDER.indexOf(a.kind) - DAY_LINE_ORDER.indexOf(b.kind))
    .map(({ kind, salary, hundredths, minutes }): PayslipLine => {
      const byMinute = hundredths === 0;
      const part = byMinute ? minutes : hundredths;
      const whole = byMinute ? facts.workMinutes : HUNDRED;
      const amount = divideRounded(BigInt(salary) * BigInt(part), BigInt(divisor) * BigInt(whole));
      return {
        kind,
        amountPiasters: -amount,
        details: {
          monthlyPiasters: salary,
          divisor,
          ...(byMinute
            ? { minutes, workMinutes: facts.workMinutes }
            : { hundredthsOfDay: hundredths }),
        },
      };
    })
    .filter((line) => line.amountPiasters !== 0);
}

/** Days not worked never take more than the salary of the days employed. */
function capLine(base: readonly PayslipLine[], taken: readonly PayslipLine[]): PayslipLine[] {
  const over = -total(taken) - total(base);
  return over > 0 ? [{ kind: 'deductionCap', amountPiasters: over, details: {} }] : [];
}

function manualLines(facts: PayFacts): PayslipLine[] {
  const line = (kind: 'tax' | 'insurance', amount: number | null): PayslipLine[] =>
    amount ? [{ kind, amountPiasters: -amount, details: {} }] : [];
  return [
    ...line('tax', facts.taxPiasters),
    ...line('insurance', facts.insurancePiasters),
    ...facts.adjustments.map(({ amountPiasters, reason }): PayslipLine => ({
      kind: 'adjustment',
      amountPiasters,
      details: { reason },
    })),
  ];
}

function warningsOf(facts: PayFacts, capped: boolean, net: number): PayrollWarning[] {
  const spans = salarySpans(facts);
  const workdays = listDatesInRange(facts.employed.from, facts.employed.to).filter((date) =>
    isWorkingDay(date, facts.calendar),
  );
  const unpaid = new Set(
    facts.days
      .filter((day) => day.outcome === 'deducted' && day.percent === HUNDRED)
      .map((day) => day.date),
  );
  const nothingPaid = workdays.length > 0 && workdays.every((date) => unpaid.has(date));
  return [
    ...(net < 0 ? ['netBelowZero' as const] : []),
    ...(nothingPaid ? ['noPaidDays' as const] : []),
    ...(spans[0] && spans[0].from > facts.employed.from ? ['salaryStartsLater' as const] : []),
    ...(capped ? ['deductionsCapped' as const] : []),
  ];
}

export function calculatePay(facts: PayFacts): PayResult {
  const monthDays = daysIn(facts.month);
  const spans = salarySpans(facts);
  const base = spans.map((span) => partOfMonth('base', span.salary, span, monthDays));
  const taken = dayLines(facts);
  const cap = capLine(base, taken);
  const lines = [
    ...base,
    ...itemLines(facts, 'allowance', monthDays),
    ...taken,
    ...cap,
    ...itemLines(facts, 'deduction', monthDays),
    ...manualLines(facts),
  ];
  const exact = total(lines);
  if (facts.settings.rounding === 'pound' && exact > 0) {
    const difference = divideRounded(exact, PIASTERS_IN_POUND) * PIASTERS_IN_POUND - exact;
    if (difference !== 0) lines.push({ kind: 'rounding', amountPiasters: difference, details: {} });
  }
  const net = total(lines);
  const isGross = (line: PayslipLine) => line.amountPiasters > 0 && line.kind !== 'deductionCap';
  const grossPiasters = total(lines.filter(isGross));
  return {
    lines,
    grossPiasters,
    deductionsPiasters: grossPiasters - net,
    netPiasters: Math.max(0, net),
    shortfallPiasters: Math.max(0, -net),
    salaryPiasters: spans.at(-1)?.salary ?? 0,
    warnings: warningsOf(facts, cap.length > 0, net),
  };
}
