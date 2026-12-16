// Splits a stored "HH:MM" (24-hour) into the parts people pick on a 12-hour clock, and joins them again.
// splitTime('17:05') is { hour: 5, minute: 5, half: 'pm' }; midnight is 12 am and noon 12 pm.
const HOURS_PER_HALF = 12;

export type DayHalf = 'am' | 'pm';
export interface TimeParts {
  /** 1 to 12 */
  hour: number;
  minute: number;
  half: DayHalf;
}

export function splitTime(time: string): TimeParts {
  const [hours = 0, minute = 0] = time.split(':').map(Number);
  return {
    hour: hours % HOURS_PER_HALF || HOURS_PER_HALF,
    minute,
    half: hours < HOURS_PER_HALF ? 'am' : 'pm',
  };
}

export function joinTime({ hour, minute, half }: TimeParts): string {
  const hours = (hour % HOURS_PER_HALF) + (half === 'pm' ? HOURS_PER_HALF : 0);
  return [hours, minute].map((value) => String(value).padStart(2, '0')).join(':');
}
