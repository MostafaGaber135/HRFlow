// What a check-in and a check-out say about the day under the company's rules. On a day off (weekend or holiday)
// nobody is late or leaves early; the day is flagged instead, for payroll (Art. 129; HRFlow does not calculate pay).
import { classifyArrival, clockTimeInTimeZone, type IsoDate } from '@hrflow/shared';
import type { AttendancePolicy } from './attendance-policy.js';
import { dayOffOn } from './day-status.js';

export function classifyCheckIn(at: Date, date: IsoDate, policy: AttendancePolicy) {
  if (dayOffOn(date, policy.calendar))
    return { status: 'present' as const, minutesLate: 0, workedOnDayOff: true };
  const arrival = classifyArrival(clockTimeInTimeZone(at, policy.timeZone), policy);
  return { ...arrival, workedOnDayOff: false };
}

/** True for a check-out before the end of a working day. */
export function isEarlyCheckOut(at: Date, date: IsoDate, policy: AttendancePolicy): boolean {
  if (dayOffOn(date, policy.calendar)) return false;
  return clockTimeInTimeZone(at, policy.timeZone) < policy.workEnd;
}
