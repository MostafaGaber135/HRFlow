// The one place that decides which language somebody sees, on the web and in e-mails: saved preference, then the
// choice made on this device, then the browser, then the company. Location and IP address are never used.
import { z } from 'zod';

export const LOCALES = ['ar', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const FALLBACK_LOCALE: Locale = 'en';

export const localeSchema = z.enum(LOCALES);

export interface LocaleSources {
  /** The language saved in the person's profile. */
  saved?: string | null;
  /** The language picked on this device. */
  device?: string | null;
  /** navigator.languages, or the parsed Accept-Language header, best first. */
  browser?: readonly string[];
  company?: string | null;
}

export function asLocale(value: string | null | undefined): Locale | undefined {
  return LOCALES.find((locale) => locale === value);
}

/** Somebody who reads Arabic gets Arabic; every other browser language gets English. */
function fromBrowser(languages: readonly string[]): Locale | undefined {
  const [first] = languages;
  if (!first) return undefined;
  return /^ar\b/i.test(first) ? 'ar' : 'en';
}

export function resolveLocale({ saved, device, browser = [], company }: LocaleSources): Locale {
  return (
    asLocale(saved) ??
    asLocale(device) ??
    fromBrowser(browser) ??
    asLocale(company) ??
    FALLBACK_LOCALE
  );
}

/** "ar-EG,ar;q=0.9,en;q=0.8" to ["ar-EG", "ar", "en"], best first. "*" says nothing about a language. */
export function parseAcceptLanguage(header: string | undefined): string[] {
  return (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...parameters] = part.trim().split(';');
      const quality = parameters.map((text) => /^\s*q=([\d.]+)\s*$/.exec(text)?.[1]).find(Boolean);
      return { tag: tag.trim(), quality: quality === undefined ? 1 : Number(quality) };
    })
    .filter(({ tag, quality }) => tag !== '' && tag !== '*' && quality > 0)
    .sort((first, second) => second.quality - first.quality)
    .map(({ tag }) => tag);
}
