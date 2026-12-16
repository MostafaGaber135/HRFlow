// Generates deterministic past attendance with the same hash rule as the design prototype,
// so the seeded calendar and tables match the reference screens. Pure: no database access.
import {
  DEFAULT_WORK_START,
  classifyArrival,
  isWorkingDay,
  listDatesInRange,
  minutesSinceMidnight,
  type ArrivalPolicy,
  type WorkCalendar,
} from '@hrflow/shared';

const HASH_SEED = 7;
const HASH_MULTIPLIER = 31;
const LAST_MINUTE_OF_DAY = 24 * 60 - 1;
const PRESENT_THRESHOLD = 72;
const LATE_THRESHOLD = 84;
const ABSENT_THRESHOLD = 91;
const EARLIEST_ARRIVAL_MINUTES = 8 * 60 + 20;
const ARRIVAL_SPREAD_MINUTES = 46;
const LATE_ARRIVAL_BASE_MINUTE = 20;
const LATE_ARRIVAL_SPREAD_MINUTES = 30;
const PRESENT_DEPARTURE_SPREAD = 25;
const LATE_DEPARTURE_BASE_MINUTE = 10;
const LATE_DEPARTURE_SPREAD = 30;

export type HistoryStatus = 'present' | 'late' | 'absent';

export interface GeneratedDay {
  date: string;
  status: HistoryStatus;
  checkIn: string | null;
  checkOut: string | null;
  minutesLate: number;
}

/** Same 32-bit string hash as the prototype (`hash` in HRFlowApp/preview.html). */
export function prototypeHash(text: string): number {
  let value = HASH_SEED;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * HASH_MULTIPLIER + text.charCodeAt(index)) >>> 0;
  }
  return value;
}

const pad = (value: number) => String(value).padStart(2, '0');

function clock(totalMinutes: number): string {
  return `${pad(Math.floor(totalMinutes / 60))}:${pad(totalMinutes % 60)}`;
}

/** The design's times assume a 09:00 start; another start time moves the whole day with it. */
export function startShift(time: string, policy: ArrivalPolicy): string {
  const shift = minutesSinceMidnight(policy.workStart) - minutesSinceMidnight(DEFAULT_WORK_START);
  return clock(Math.min(Math.max(minutesSinceMidnight(time) + shift, 0), LAST_MINUTE_OF_DAY));
}

/** The prototype also rolls "leave"; without a request behind it we record the day as present. */
function rollStatus(employeeKey: string, date: string): HistoryStatus {
  const roll = prototypeHash(employeeKey + date) % 100;
  if (roll < PRESENT_THRESHOLD || roll >= ABSENT_THRESHOLD) return 'present';
  return roll < LATE_THRESHOLD ? 'late' : 'absent';
}

function presentTimes(employeeKey: string, date: string): [string, string] {
  const arrival =
    EARLIEST_ARRIVAL_MINUTES + (prototypeHash(date + employeeKey) % ARRIVAL_SPREAD_MINUTES);
  const departureMinute = prototypeHash(employeeKey + date) % PRESENT_DEPARTURE_SPREAD;
  return [clock(arrival), `17:${pad(departureMinute)}`];
}

function lateTimes(employeeKey: string, date: string): [string, string] {
  const arrivalMinute =
    LATE_ARRIVAL_BASE_MINUTE + (prototypeHash(date + employeeKey) % LATE_ARRIVAL_SPREAD_MINUTES);
  const departureMinute =
    LATE_DEPARTURE_BASE_MINUTE + (prototypeHash(employeeKey + date) % LATE_DEPARTURE_SPREAD);
  return [`09:${pad(arrivalMinute)}`, `17:${pad(departureMinute)}`];
}

export function buildDay(
  employeeKey: string,
  date: string,
  status: HistoryStatus,
  policy: ArrivalPolicy,
): GeneratedDay {
  if (status === 'absent') {
    return { date, status, checkIn: null, checkOut: null, minutesLate: 0 };
  }
  const [checkIn, checkOut] = (
    status === 'late' ? lateTimes(employeeKey, date) : presentTimes(employeeKey, date)
  ).map((time) => startShift(time, policy)) as [string, string];
  return {
    date,
    status,
    checkIn,
    checkOut,
    minutesLate: classifyArrival(checkIn, policy).minutesLate,
  };
}

export interface HistoryInput {
  employeeKey: string;
  from: string;
  to: string;
  calendar: WorkCalendar;
  policy: ArrivalPolicy;
  /** Dates covered by approved leave; skipped here and recorded as leave by the caller. */
  leaveDates: ReadonlySet<string>;
  overrides?: Record<string, HistoryStatus>;
}

export function generateHistory(input: HistoryInput): GeneratedDay[] {
  return listDatesInRange(input.from, input.to)
    .filter((date) => isWorkingDay(date, input.calendar) && !input.leaveDates.has(date))
    .map((date) => {
      const status = input.overrides?.[date] ?? rollStatus(input.employeeKey, date);
      return buildDay(input.employeeKey, date, status, input.policy);
    });
}
