// Decides what one person's day shows: having come to work wins, then a day before tracking started is "untracked",
// then weekends and holidays (a day off is never absence or leave, whatever was stored), then the stored record and
// an approved leave; a past working day with nothing is absent, today and the future are "none". docs/ATTENDANCE.md.
import { isWorkingDay, type DayStatus, type IsoDate, type WorkCalendar } from '@hrflow/shared';
import type { AttendanceStatus } from '../generated/prisma/client.js';

export interface DayFacts {
  date: IsoDate;
  today: IsoDate;
  /** The first day attendance counts for this person (tracking-start.ts). */
  trackedFrom: IsoDate;
  recordStatus: AttendanceStatus | null;
  onApprovedLeave: boolean;
  calendar: WorkCalendar;
}

/** Why nobody is expected on this date; null on a working day. */
export function dayOffOn(date: IsoDate, calendar: WorkCalendar): 'weekend' | 'holiday' | null {
  if (isWorkingDay(date, calendar)) return null;
  return calendar.holidays.includes(date) ? 'holiday' : 'weekend';
}

export function resolveDayStatus(facts: DayFacts): DayStatus {
  const { date, recordStatus } = facts;
  if (recordStatus === 'present' || recordStatus === 'late') return recordStatus;
  if (date < facts.trackedFrom) return 'untracked';
  const dayOff = dayOffOn(date, facts.calendar);
  if (dayOff) return dayOff;
  if (recordStatus) return recordStatus;
  if (facts.onApprovedLeave) return 'leave';
  return date >= facts.today ? 'none' : 'absent';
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
