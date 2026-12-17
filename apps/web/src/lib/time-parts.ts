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

const MINUTES_PER_HOUR = 60;
const ARABIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;
const AFTERNOON = /p\.?\s?m\.?|م|مساء/i;
const MORNING = /a\.?\s?m\.?|ص|صباح/i;
const CLOCK = /^(\d{1,2})(?:\s*[:.٫]?\s*(\d{2}))?$/;

/** ٠١٢ and ۰۱۲ as 012, so a time typed on an Arabic keyboard reads the same. */
function westernDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= PERSIAN_ZERO ? PERSIAN_ZERO : ARABIC_ZERO));
  });
}

/**
 * A time as people type it, as "HH:MM": "9", "9:30", "0930", "21:30", "9:30 pm", "٩:٣٠ م". With AM/PM (ص/م) the hour
 * is 1 to 12; without, 0 to 23. Null when it is not a time.
 */
export function parseTime(typed: string): string | null {
  const text = westernDigits(typed).trim();
  const half: DayHalf | null = AFTERNOON.test(text) ? 'pm' : MORNING.test(text) ? 'am' : null;
  const clock = CLOCK.exec(text.replace(AFTERNOON, '').replace(MORNING, '').trim());
  if (!clock) return null;
  const hour = Number(clock[1]);
  const minute = Number(clock[2] ?? 0);
  if (minute >= MINUTES_PER_HOUR) return null;
  if (half) {
    if (hour < 1 || hour > HOURS_PER_HALF) return null;
    return joinTime({ hour, minute, half });
  }
  if (hour >= HOURS_PER_HALF * 2) return null;
  return joinTime(splitTime(`${String(hour)}:${String(minute)}`));
}
