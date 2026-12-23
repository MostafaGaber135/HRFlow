// Pure helpers for Home: the big clock's parts and the greeting from the server time in the company zone,
// the day's check-in state, and the distance wording ("42 m", "1.8 km").
import { clockTimeInTimeZone, type TodayAttendance } from '@hrflow/shared';
import type { ClockFace } from '@/components/hr/check-in-card';
import type { Locale } from '@/lib/format';

export type DayState = 'out' | 'in' | 'done';

const NOON = 12;
const EVENING = 17;
const METERS_PER_KILOMETER = 1000;

export function clockFace(now: Date, timeZone: string, locale: Locale): ClockFace {
  const [hours = 0, minutes = 0] = clockTimeInTimeZone(now, timeZone).split(':').map(Number);
  const seconds = new Intl.DateTimeFormat('en-GB', { timeZone, second: '2-digit' }).format(now);
  const hour12 = hours % NOON || NOON;
  const meridiem = hours < NOON ? (locale === 'ar' ? 'ص' : 'AM') : locale === 'ar' ? 'م' : 'PM';
  return {
    hoursMinutes: `${String(hour12).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
    seconds: seconds.padStart(2, '0'),
    meridiem,
  };
}

export function greetingKey(now: Date, timeZone: string) {
  const hour = Number(clockTimeInTimeZone(now, timeZone).slice(0, 2));
  if (hour < NOON) return 'greetingMorning';
  return hour < EVENING ? 'greetingAfternoon' : 'greetingEvening';
}

export function dayState(record: TodayAttendance['record']): DayState {
  if (!record?.checkInAt) return 'out';
  return record.checkOutAt ? 'done' : 'in';
}

/** Before the end of a working day, so checking out asks first; the server decides again. */
export function isBeforeWorkEnd(
  { dayOff, workEnd, timeZone }: Pick<TodayAttendance, 'dayOff' | 'workEnd' | 'timeZone'>,
  now: Date,
): boolean {
  return dayOff === null && clockTimeInTimeZone(now, timeZone) < workEnd;
}

/** "42 m" under a kilometer, otherwise "1.8 km"; the unit word comes from the translations. */
export function distanceParts(meters: number): { key: 'meters' | 'kilometers'; value: string } {
  if (meters < METERS_PER_KILOMETER) return { key: 'meters', value: String(meters) };
  return { key: 'kilometers', value: (meters / METERS_PER_KILOMETER).toFixed(1) };
}

/** "08:52 AM" for a wall-clock "HH:MM" such as the company's working hours. */
export function formatClockTime(time: string, locale: Locale): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const meridiem = hours < NOON ? (locale === 'ar' ? 'ص' : 'AM') : locale === 'ar' ? 'م' : 'PM';
  return `${String(hours % NOON || NOON).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${meridiem}`;
}
