// The company's work calendar on ISO dates (YYYY-MM-DD): working weekdays, public holidays excluded. Leave days are
// counted in leave-days.ts.
import { z } from 'zod';

const MILLISECONDS_PER_DAY = 86_400_000;

export const isoDateSchema = z.iso.date();
export type IsoDate = z.infer<typeof isoDateSchema>;

export interface WorkCalendar {
  /** JavaScript weekday numbers that are working days (0 = Sunday). */
  workingWeekdays: readonly number[];
  /** Public holidays as ISO dates. */
  holidays: readonly IsoDate[];
}

function parseIsoDateAsUtc(isoDate: IsoDate): Date {
  return new Date(`${isoDateSchema.parse(isoDate)}T00:00:00Z`);
}

function toIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

export function isWorkingDay(isoDate: IsoDate, calendar: WorkCalendar): boolean {
  const weekday = parseIsoDateAsUtc(isoDate).getUTCDay();
  return calendar.workingWeekdays.includes(weekday) && !calendar.holidays.includes(isoDate);
}

/** Every ISO date from `from` to `to`, both included. Empty when `to` is before `from`. */
export function listDatesInRange(from: IsoDate, to: IsoDate): IsoDate[] {
  const start = parseIsoDateAsUtc(from).getTime();
  const end = parseIsoDateAsUtc(to).getTime();
  const dates: IsoDate[] = [];
  for (let time = start; time <= end; time += MILLISECONDS_PER_DAY) {
    dates.push(toIsoDate(new Date(time)));
  }
  return dates;
}
