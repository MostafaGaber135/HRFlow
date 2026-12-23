// The free text of the demo: what the server writes instead of a visitor's words, and every sample reason and comment
// in both languages, so the answers can follow the language on the visitor's screen.
import type { Bilingual, Locale } from '@hrflow/shared';
import { LEAVE_REQUESTS } from './data/sample-data.js';

/** Stands in for a leave reason or a rejection's comment: strangers' words are never kept or shown. */
export const DEMO_TEXT: Bilingual = { ar: 'طلب تجريبي', en: 'Demo request' };

const TEXTS = new Map<string, Bilingual>(
  [
    DEMO_TEXT,
    ...LEAVE_REQUESTS.flatMap((request) => [
      request.reason,
      ...request.comments.map((comment) => comment.text),
    ]),
  ].flatMap((text) => [[text.ar, text] as const, [text.en, text] as const]),
);

function isPlain(value: object): value is Record<string, unknown> {
  return Object.getPrototypeOf(value) === Object.prototype;
}

/** The same answer with every known sample text in this language; everything else is left as it is. */
export function inLanguage(value: unknown, locale: Locale): unknown {
  if (typeof value === 'string') return TEXTS.get(value)?.[locale] ?? value;
  if (Array.isArray(value)) return value.map((item) => inLanguage(item, locale));
  if (value !== null && typeof value === 'object' && isPlain(value))
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, inLanguage(item, locale)]),
    );
  return value;
}
