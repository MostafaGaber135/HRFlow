// Leave years and the date arithmetic the leave engine needs, on ISO dates (YYYY-MM-DD) in UTC so no time zone
// can move a day. A leave year is named after the calendar year it starts in: with a July start, 2026 runs
// 2026-07-01 to 2027-06-30.
import type { IsoDate } from './working-days.js';

const MONTHS_PER_YEAR = 12;
const MILLISECONDS_PER_DAY = 86_400_000;
const pad = (value: number) => String(value).padStart(2, '0');

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function partsOf(date: IsoDate): DateParts {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return { year, month, day };
}

const isoOf = ({ year, month, day }: DateParts): IsoDate => `${year}-${pad(month)}-${pad(day)}`;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The same day `months` later (or earlier); the 31st becomes the month's last day when it has fewer. */
export function addMonths(date: IsoDate, months: number): IsoDate {
  const { year, month, day } = partsOf(date);
  const index = year * MONTHS_PER_YEAR + (month - 1) + months;
  const next = { year: Math.floor(index / MONTHS_PER_YEAR), month: (index % MONTHS_PER_YEAR) + 1 };
  return isoOf({ ...next, day: Math.min(day, daysInMonth(next.year, next.month)) });
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * MILLISECONDS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

/** Calendar days from `from` to `to`, both included. */
export function calendarDaysBetween(from: IsoDate, to: IsoDate): number {
  return (
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MILLISECONDS_PER_DAY + 1
  );
}

/** Whole months from `from` until `to` (exclusive): 2026-01-15 → 2026-07-15 is 6. */
export function completedMonths(from: IsoDate, to: IsoDate): number {
  if (to <= from) return 0;
  const a = partsOf(from);
  const b = partsOf(to);
  const months = (b.year - a.year) * MONTHS_PER_YEAR + (b.month - a.month);
  return addMonths(from, months) <= to ? months : months - 1;
}

/** Whole years of age on `date` for someone born on `birthDate`: 50 from the 50th birthday itself. */
export function ageOn(birthDate: IsoDate, date: IsoDate): number {
  return Math.floor(completedMonths(birthDate, date) / MONTHS_PER_YEAR);
}

export interface LeaveYearRange {
  year: number;
  /** First day. */
  start: IsoDate;
  /** Last day. */
  end: IsoDate;
}

/** The leave year a date falls in, for a company whose leave year starts in `startMonth` (1 = January). */
export function leaveYearOf(date: IsoDate, startMonth: number): number {
  const { year, month } = partsOf(date);
  return month >= startMonth ? year : year - 1;
}

export function leaveYearRange(year: number, startMonth: number): LeaveYearRange {
  const start = isoOf({ year, month: startMonth, day: 1 });
  return { year, start, end: addDays(addMonths(start, MONTHS_PER_YEAR), -1) };
}
