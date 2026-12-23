// How many days a leave request takes, and in which leave years. This is the only place that counts them: the form,
// the server, the seed and every recalculation after a calendar change go through countLeaveDays.
import type { LeaveTypeKey } from './domain.js';
import { LEAVE_CATALOGUE } from './leave-catalogue.js';
import { calendarDaysBetween, leaveYearOf, leaveYearRange } from './leave-year.js';
import { isWorkingDay, listDatesInRange, type IsoDate, type WorkCalendar } from './working-days.js';

export interface LeavePeriod {
  from: IsoDate;
  to: IsoDate;
}

/** Days in one leave year, named after the calendar year it starts in. */
export interface LeaveYearDays {
  year: number;
  days: number;
}

/** Working days on the company's calendar, or calendar days for maternity and Hajj leave. */
export function countLeaveDays(
  type: LeaveTypeKey,
  { from, to }: LeavePeriod,
  calendar: WorkCalendar,
): number {
  return LEAVE_CATALOGUE[type].counts === 'calendar'
    ? calendarDaysBetween(from, to)
    : listDatesInRange(from, to).filter((date) => isWorkingDay(date, calendar)).length;
}

/** The same days split by leave year, oldest first; a year without any day is left out. */
export function splitLeaveDays(
  type: LeaveTypeKey,
  { from, to }: LeavePeriod,
  calendar: WorkCalendar,
  leaveYearStartMonth: number,
): LeaveYearDays[] {
  const parts: LeaveYearDays[] = [];
  const last = leaveYearOf(to, leaveYearStartMonth);
  for (let year = leaveYearOf(from, leaveYearStartMonth); year <= last; year += 1) {
    const { start, end } = leaveYearRange(year, leaveYearStartMonth);
    const part = { from: from > start ? from : start, to: to < end ? to : end };
    const days = countLeaveDays(type, part, calendar);
    if (days > 0) parts.push({ year, days });
  }
  return parts;
}

export function totalDays(parts: readonly LeaveYearDays[]): number {
  return parts.reduce((total, part) => total + part.days, 0);
}

/** The days of one leave year; 0 when the list has none. */
export function daysOfYear(parts: readonly LeaveYearDays[], year: number): number {
  return totalDays(parts.filter((part) => part.year === year));
}
