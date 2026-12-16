// The rules a leave period must pass, shared by the form (live preview) and the server (final word).
// Every day of a request counts against the balance of the year it starts in.
import { countWorkingDays, type IsoDate, type WorkCalendar } from './working-days.js';

export const MIN_LEAVE_REASON_LENGTH = 3;
export const MAX_LEAVE_REASON_LENGTH = 1000;
export const MAX_COMMENT_LENGTH = 2000;
/** Longest range one request may cover, in calendar days. */
export const MAX_LEAVE_RANGE_DAYS = 366;
/** Leave types with a required attachment need it only for more than this many working days. */
export const DAYS_WITHOUT_ATTACHMENT = 2;

/** One rule for the form and the server: such leave needs a file once it is longer than two working days. */
export function needsAttachment(requiredForType: boolean, workingDays: number): boolean {
  return requiredForType && workingDays > DAYS_WITHOUT_ATTACHMENT;
}

export type LeavePeriodProblem = 'LEAVE_IN_PAST' | 'NO_WORKING_DAYS' | 'INSUFFICIENT_BALANCE';

export interface LeavePeriod {
  from: IsoDate;
  to: IsoDate;
}

export interface LeavePeriodContext {
  /** Today in the company's time zone. */
  today: IsoDate;
  calendar: WorkCalendar;
  /** Days left for this leave type in the year the period starts; null when the type has no limit. */
  remainingDays: number | null;
}

const YEAR_LENGTH = 4;
const MILLISECONDS_PER_DAY = 86_400_000;

export function yearOf(date: IsoDate): number {
  return Number(date.slice(0, YEAR_LENGTH));
}

export function findLeavePeriodProblem(
  { from, to }: LeavePeriod,
  { today, calendar, remainingDays }: LeavePeriodContext,
): LeavePeriodProblem | null {
  if (from < today) return 'LEAVE_IN_PAST';
  const days = countWorkingDays(from, to, calendar);
  if (days === 0) return 'NO_WORKING_DAYS';
  if (remainingDays !== null && days > remainingDays) return 'INSUFFICIENT_BALANCE';
  return null;
}

/** True when the range is in order and no longer than one request may be. */
export function isValidLeaveRange({ from, to }: LeavePeriod): boolean {
  if (to < from) return false;
  const span = Date.parse(to) - Date.parse(from);
  return span / MILLISECONDS_PER_DAY < MAX_LEAVE_RANGE_DAYS;
}
