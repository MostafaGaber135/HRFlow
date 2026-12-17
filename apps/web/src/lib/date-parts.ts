// A stored date ("YYYY-MM-DD") as the day, month and year people pick, and back. Parts may be missing while the
// person is still choosing; a full date is moved into [min, max] rather than refused.
import type { IsoDate } from '@hrflow/shared';

export interface DateParts {
  day: number | null;
  month: number | null;
  year: number | null;
}

export const NO_DATE: DateParts = { day: null, month: null, year: null };
const pad = (value: number, width: number) => String(value).padStart(width, '0');

export function splitDate(isoDate: IsoDate): DateParts {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return NO_DATE;
  const [year = 0, month = 0, day = 0] = isoDate.split('-').map(Number);
  return { day, month, year };
}

export function daysInMonth(year: number | null, month: number | null): number {
  if (!month) return 31;
  return new Date(Date.UTC(year ?? 2000, month, 0)).getUTCDate();
}

/** The full date, with the day lowered to fit the month (31 → 30 in April); '' while a part is missing. */
export function joinDate({ day, month, year }: DateParts): IsoDate {
  if (!day || !month || !year) return '';
  const fitted = Math.min(day, daysInMonth(year, month));
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(fitted, 2)}`;
}

export function clampDate(isoDate: IsoDate, min?: IsoDate, max?: IsoDate): IsoDate {
  if (min && isoDate < min) return min;
  if (max && isoDate > max) return max;
  return isoDate;
}

/** Years offered: from min's (or `fallbackFrom`) to max's (or `fallbackTo`), and always the current value's. */
export function yearChoices(
  { min, max, value }: { min?: IsoDate; max?: IsoDate; value: DateParts },
  fallbackFrom: number,
  fallbackTo: number,
): number[] {
  const first = min ? Number(min.slice(0, 4)) : fallbackFrom;
  const last = max ? Number(max.slice(0, 4)) : fallbackTo;
  const years = Array.from({ length: Math.max(last - first + 1, 0) }, (_, index) => first + index);
  if (value.year && !years.includes(value.year)) years.push(value.year);
  return years.sort((a, b) => a - b);
}
