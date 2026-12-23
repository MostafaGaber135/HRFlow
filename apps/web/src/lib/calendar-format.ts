// Calendar-date wording from the design for dates without a time (YYYY-MM-DD): "14 Dec 2026", "8–9 Dec 2026",
// "December 2026", weekday names, "2 أيام" / "2 days", and worked time as "8h 05m" / "8 س 05 د".
import type { IsoDate } from '@hrflow/shared';
import type { Locale } from './format';

const MONTHS_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];
const MONTHS_EN_SHORT = [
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
const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const MONTHS: Record<Locale, readonly string[]> = { ar: MONTHS_AR, en: MONTHS_EN };
/** Full weekday names, Sunday first. */
export const WEEKDAYS: Record<Locale, readonly string[]> = {
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
/** Column heads of the attendance calendar, Sunday first. */
export const WEEKDAYS_SHORT: Record<Locale, readonly string[]> = {
  ar: ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};
const MINUTES_PER_HOUR = 60;
const ARABIC_PLURALS = new Intl.PluralRules('ar');

function parts(isoDate: IsoDate) {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  return { year, monthIndex: month - 1, day };
}

/** "14 ديسمبر 2026" / "14 Dec 2026"; without the year when `short`. */
export function formatIsoDate(isoDate: IsoDate, locale: Locale, short = false): string {
  const { year, monthIndex, day } = parts(isoDate);
  const month = (locale === 'ar' ? MONTHS_AR : MONTHS_EN_SHORT)[monthIndex] ?? '';
  return short ? `${String(day)} ${month}` : `${String(day)} ${month} ${String(year)}`;
}

/** "20 Dec 2026", "8–9 Dec 2026" inside one month, "28 Dec – 2 Jan 2027" across months. */
export function formatDateRange(from: IsoDate, to: IsoDate, locale: Locale): string {
  if (from === to) return formatIsoDate(from, locale);
  if (from.slice(0, 7) === to.slice(0, 7))
    return `${String(parts(from).day)}–${formatIsoDate(to, locale)}`;
  return `${formatIsoDate(from, locale, true)} – ${formatIsoDate(to, locale)}`;
}

/** "ديسمبر 2026" / "December 2026" for a YYYY-MM month. */
export function formatMonthYear(month: string, locale: Locale): string {
  const { year, monthIndex } = parts(`${month}-01`);
  return `${(locale === 'ar' ? MONTHS_AR : MONTHS_EN)[monthIndex] ?? ''} ${String(year)}`;
}

export function weekdayName(isoDate: IsoDate, locale: Locale): string {
  const { year, monthIndex, day } = parts(isoDate);
  return WEEKDAYS[locale][new Date(Date.UTC(year, monthIndex, day)).getUTCDay()] ?? '';
}

/** "يوم واحد", "يومان", "3 أيام", "11 يومًا" / "1 day", "3 days". */
export function formatDays(count: number, locale: Locale): string {
  const number = String(count);
  if (locale === 'en') return `${number} ${count === 1 ? 'day' : 'days'}`;
  const forms: Record<Intl.LDMLPluralRule, string> = {
    zero: `${number} يوم`,
    one: 'يوم واحد',
    two: 'يومان',
    few: `${number} أيام`,
    many: `${number} يومًا`,
    other: `${number} يوم`,
  };
  return forms[ARABIC_PLURALS.select(count)];
}

/** "8h 05m" / "8 س 05 د". */
export function formatDuration(minutes: number, locale: Locale): string {
  const safe = Math.max(0, Math.floor(minutes));
  const hours = String(Math.floor(safe / MINUTES_PER_HOUR));
  const rest = String(safe % MINUTES_PER_HOUR).padStart(2, '0');
  return locale === 'ar' ? `${hours} س ${rest} د` : `${hours}h ${rest}m`;
}

/** The month (YYYY-MM) `offset` months away. */
export function shiftMonth(month: string, offset: number): string {
  const { year, monthIndex } = parts(`${month}-01`);
  const shifted = new Date(Date.UTC(year, monthIndex + offset, 1));
  return shifted.toISOString().slice(0, 7);
}
