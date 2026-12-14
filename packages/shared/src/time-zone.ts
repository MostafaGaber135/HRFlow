// Converts a wall-clock time in a company time zone (e.g. Africa/Cairo) to a UTC instant and back.
// Use zonedTimeToUtc('2026-12-14', '08:41', 'Africa/Cairo') on the server; never trust the client clock.
import type { IsoDate } from './working-days.js';

const MILLISECONDS_PER_MINUTE = 60_000;

function partsInTimeZone(instant: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') {
      parts[part.type] = Number(part.value);
    }
  }
  return parts;
}

/** Minutes the zone is ahead of UTC at the given instant (Cairo: +120 in winter, +180 in summer). */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = partsInTimeZone(instant, timeZone);
  const wallClockAsUtc = Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  const instantWithoutMilliseconds = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((wallClockAsUtc - instantWithoutMilliseconds) / MILLISECONDS_PER_MINUTE);
}

export function zonedTimeToUtc(isoDate: IsoDate, time: string, timeZone: string): Date {
  const wallClockAsUtc = new Date(`${isoDate}T${time}:00Z`).getTime();
  const firstGuessOffset = timeZoneOffsetMinutes(new Date(wallClockAsUtc), timeZone);
  const firstGuess = wallClockAsUtc - firstGuessOffset * MILLISECONDS_PER_MINUTE;
  const correctedOffset = timeZoneOffsetMinutes(new Date(firstGuess), timeZone);
  return new Date(wallClockAsUtc - correctedOffset * MILLISECONDS_PER_MINUTE);
}

/** The calendar date (YYYY-MM-DD) of an instant as seen in the time zone. */
export function isoDateInTimeZone(instant: Date, timeZone: string): IsoDate {
  const parts = partsInTimeZone(instant, timeZone);
  const twoDigits = (value: number | undefined) => String(value ?? 0).padStart(2, '0');
  return `${String(parts.year)}-${twoDigits(parts.month)}-${twoDigits(parts.day)}`;
}

/** The wall-clock time (HH:MM, 24-hour) of an instant as seen in the time zone. */
export function clockTimeInTimeZone(instant: Date, timeZone: string): string {
  const parts = partsInTimeZone(instant, timeZone);
  const twoDigits = (value: number | undefined) => String(value ?? 0).padStart(2, '0');
  return `${twoDigits(parts.hour)}:${twoDigits(parts.minute)}`;
}
