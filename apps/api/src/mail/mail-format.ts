// Dates, months and counts as they read inside an e-mail, with Latin digits in both languages like the app.
import { resolveLocale, type Locale } from '@hrflow/shared';

const TAG: Record<Locale, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' };
const ARABIC_DAYS: Partial<Record<Intl.LDMLPluralRule, (count: number) => string>> = {
  one: () => 'يوم واحد',
  two: () => 'يومان',
  few: (count) => `${String(count)} أيام`,
};

/** "17 December 2026, 21:05 (Africa/Cairo)" in the company's time zone. */
export function formatMoment(moment: Date, locale: Locale, timeZone: string): string {
  const text = new Intl.DateTimeFormat(TAG[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(moment);
  return `${text} (${timeZone})`;
}

/** "Chrome on Windows", "Chrome على Windows", or "Unknown device" when nothing is recognised. */
export function formatDevice(
  device: { browser: string | null; system: string | null },
  locale: Locale,
): string {
  const { browser, system } = device;
  const arabic = locale === 'ar';
  if (browser && system) return arabic ? `${browser} على ${system}` : `${browser} on ${system}`;
  return browser ?? system ?? (arabic ? 'جهاز غير معروف' : 'Unknown device');
}

export function recipientLocale(saved: string | null, company: string | null): Locale {
  return resolveLocale({ saved, company });
}

export function formatPeriod(from: Date, to: Date, locale: Locale): string {
  const formatter = new Intl.DateTimeFormat(TAG[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const [first, last] = [formatter.format(from), formatter.format(to)];
  return first === last ? first : `${first} – ${last}`;
}

/** "2026-11" as "November 2026". */
export function formatMonth(month: string, locale: Locale): string {
  return new Intl.DateTimeFormat(TAG[locale], {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** `afterPreposition`: Arabic "لمدة يومين", not "لمدة يومان". */
export function formatDays(count: number, locale: Locale, afterPreposition = false): string {
  if (locale === 'en') return count === 1 ? '1 day' : `${String(count)} days`;
  const rule = new Intl.PluralRules('ar').select(count);
  if (afterPreposition && rule === 'two') return 'يومين';
  return ARABIC_DAYS[rule]?.(count) ?? `${String(count)} يومًا`;
}
