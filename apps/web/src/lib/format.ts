// Locale-aware formatting that follows the design copy rules: Western digits in both languages,
// "14 ديسمبر 2026" / "14 Dec 2026", 12-hour times with ص/م or AM/PM, company time zone (Africa/Cairo).
import { DEFAULT_TIME_ZONE } from '@hrflow/shared';

export type Locale = 'ar' | 'en';

/** Arabic with Latin digits, as the design requires. */
const INTL_LOCALE: Record<Locale, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' };

function dateParts(instant: Date, locale: Locale, timeZone: string) {
  const formatter = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone,
    day: 'numeric',
    month: locale === 'ar' ? 'long' : 'short',
    year: 'numeric',
  });
  const parts = formatter.formatToParts(instant);
  const find = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return { day: find('day'), month: find('month'), year: find('year') };
}

/** The design's English month abbreviations; ICU's en-GB writes "Sept", the design "Sep". */
const ENGLISH_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function englishMonth(instant: Date, timeZone: string): string {
  const month = new Intl.DateTimeFormat('en-GB', { timeZone, month: 'numeric' }).format(instant);
  return ENGLISH_MONTHS[Number(month) - 1] ?? month;
}

/** "14 ديسمبر 2026" or "14 Dec 2026". */
export function formatDate(instant: Date, locale: Locale, timeZone = DEFAULT_TIME_ZONE): string {
  const { day, month, year } = dateParts(instant, locale, timeZone);
  return `${day} ${locale === 'en' ? englishMonth(instant, timeZone) : month} ${year}`;
}

/** "08:52 ص" or "08:52 AM": two-digit hour, 12-hour clock. */
export function formatTime(instant: Date, locale: Locale, timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(instant);
  const find = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const meridiem = locale === 'ar' ? find('dayPeriod') : find('dayPeriod').toUpperCase();
  return `${find('hour').padStart(2, '0')}:${find('minute')} ${meridiem}`;
}

/** A stored HH:MM clock time as "09:15 ص" or "9:15 AM". */
export function formatClockTime(time: string, locale: Locale): string {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const text = formatTime(new Date(Date.UTC(2000, 0, 1, hour, minute)), locale, 'UTC');
  return locale === 'en' ? text.replace(/^0/, '') : text;
}

/** "14 Dec · 07:56 AM": a moment in a request's history, without the year. */
export function formatShortDateTime(
  instant: Date,
  locale: Locale,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  return `${formatShortDate(instant, locale, timeZone)} · ${formatTime(instant, locale, timeZone)}`;
}

/** "14 ديسمبر" or "14 Dec". */
export function formatShortDate(
  instant: Date,
  locale: Locale,
  timeZone = DEFAULT_TIME_ZONE,
): string {
  const { day, month } = dateParts(instant, locale, timeZone);
  return `${day} ${locale === 'en' ? englishMonth(instant, timeZone) : month}`;
}

/** Formats a whole number with Latin digits and locale grouping (1,250). */
export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
}
