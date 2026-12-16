// Moves the sample requests and notifications from the design's demo morning (14 Dec 2026) to another day. Pure.
// Leave keeps its length in working days and lands on working days; nothing recorded happens after `now`.
import { countWorkingDays, isWorkingDay, type IsoDate, type WorkCalendar } from '@hrflow/shared';
import { DEMO_TODAY, type SampleNotification, type SampleRequest } from './sample-data.js';

const MILLISECONDS_PER_DAY = 86_400_000;

/** A moment in Cairo: the date and "YYYY-MM-DD HH:MM". */
export interface LocalNow {
  date: IsoDate;
  dateTime: string;
}

export function shiftDate(isoDate: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(isoDate) + days * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);
}

function daysSinceDemo(date: IsoDate): number {
  return Math.round((Date.parse(date) - Date.parse(DEMO_TODAY)) / MILLISECONDS_PER_DAY);
}

function nextWorkingDay(date: IsoDate, calendar: WorkCalendar): IsoDate {
  let day = date;
  while (!isWorkingDay(day, calendar)) day = shiftDate(day, 1);
  return day;
}

function lastDayOf(from: IsoDate, workingDays: number, calendar: WorkCalendar): IsoDate {
  let day = from;
  for (let left = workingDays - 1; left > 0; left -= 1)
    day = nextWorkingDay(shiftDate(day, 1), calendar);
  return day;
}

/** "2026-12-13 16:02" on the day that is as far from today as it was from the demo day, but never in the future. */
function shiftMoment(at: string, now: LocalNow): string {
  const moved = `${shiftDate(at.slice(0, 10), daysSinceDemo(now.date))}${at.slice(10)}`;
  return moved < now.dateTime ? moved : now.dateTime;
}

interface Calendars {
  /** The calendar the samples were written for, and the company's own one. */
  original: WorkCalendar;
  current: WorkCalendar;
}

export function shiftRequests(
  requests: readonly SampleRequest[],
  now: LocalNow,
  { original, current }: Calendars,
): SampleRequest[] {
  return requests.map((request) => {
    const length = countWorkingDays(request.from, request.to, original);
    const from = nextWorkingDay(shiftDate(request.from, daysSinceDemo(now.date)), current);
    return {
      ...request,
      from,
      to: lastDayOf(from, length, current),
      audit: request.audit.map((entry) => ({ ...entry, at: shiftMoment(entry.at, now) })),
      comments: request.comments.map((entry) => ({ ...entry, at: shiftMoment(entry.at, now) })),
    };
  });
}

export function shiftNotifications(
  notifications: readonly SampleNotification[],
  now: LocalNow,
): SampleNotification[] {
  return notifications.map((entry) => ({ ...entry, at: shiftMoment(entry.at, now) }));
}
