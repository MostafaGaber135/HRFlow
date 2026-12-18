// Decides what one person's day shows when there is no simpler answer: a stored record wins, then weekends and
// holidays (a day off is not a leave day, so nobody counts as "on leave" on a holiday), then an approved leave; a past working day with nothing is absent, today and the future are "none".
import { isWorkingDay, type DayStatus, type IsoDate, type WorkCalendar } from '@hrflow/shared';
import type { AttendanceStatus } from '../generated/prisma/client.js';

export interface DayFacts {
  date: IsoDate;
  today: IsoDate;
  /** The person's hire date: days before it are "none", not absent. */
  joinedOn: IsoDate;
  recordStatus: AttendanceStatus | null;
  onApprovedLeave: boolean;
  calendar: WorkCalendar;
}

function nonWorkingStatus(date: IsoDate, calendar: WorkCalendar): DayStatus {
  return calendar.holidays.includes(date) ? 'holiday' : 'weekend';
}

export function resolveDayStatus(facts: DayFacts): DayStatus {
  if (facts.recordStatus) return facts.recordStatus;
  if (!isWorkingDay(facts.date, facts.calendar))
    return nonWorkingStatus(facts.date, facts.calendar);
  if (facts.onApprovedLeave) return 'leave';
  if (facts.date >= facts.today || facts.date < facts.joinedOn) return 'none';
  return 'absent';
}

/** True when `date` falls inside any of the inclusive ISO date ranges. */
export function isInAnyRange(
  date: IsoDate,
  ranges: readonly { from: IsoDate; to: IsoDate }[],
): boolean {
  return ranges.some((range) => date >= range.from && date <= range.to);
}

export const toIsoDate = (date: Date): IsoDate => date.toISOString().slice(0, 10);
export const asDbDate = (isoDate: IsoDate): Date => new Date(`${isoDate}T00:00:00Z`);

export function addDays(date: IsoDate, days: number): IsoDate {
  const moved = asDbDate(date);
  moved.setUTCDate(moved.getUTCDate() + days);
  return toIsoDate(moved);
}
