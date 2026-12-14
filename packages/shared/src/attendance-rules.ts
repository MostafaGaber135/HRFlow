// Lateness rule from the design: arriving after work start + grace period marks the day late.
// classifyArrival('09:34', { workStart: '09:00', gracePeriodMinutes: 15 }) -> { status: 'late', minutesLate: 34 }.
import { z } from 'zod';

const MINUTES_PER_HOUR = 60;

export const clockTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');

export interface ArrivalPolicy {
  workStart: string;
  gracePeriodMinutes: number;
}

export interface ArrivalResult {
  status: 'present' | 'late';
  /** Minutes after work start; 0 when inside the grace period. */
  minutesLate: number;
}

export function minutesSinceMidnight(clockTime: string): number {
  const [hours = 0, minutes = 0] = clockTimeSchema.parse(clockTime).split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

export function classifyArrival(checkInTime: string, policy: ArrivalPolicy): ArrivalResult {
  const minutesAfterStart =
    minutesSinceMidnight(checkInTime) - minutesSinceMidnight(policy.workStart);
  if (minutesAfterStart <= policy.gracePeriodMinutes) {
    return { status: 'present', minutesLate: 0 };
  }
  return { status: 'late', minutesLate: minutesAfterStart };
}
