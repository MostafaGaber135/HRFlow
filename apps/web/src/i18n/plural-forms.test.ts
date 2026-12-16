// Every counted text must have the plural forms its language needs (English 2, Arabic 6), and no text may put a
// number in front of a fixed noun. This guards new copy as well as the copy that exists today.
import { describe, expect, it } from 'vitest';
import { createI18n, resources } from './index';

const FORM = /_(zero|one|two|few|many|other)$/;
const ARABIC_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];
const NOUN_AFTER_VALUE =
  /\{\{(?:count|value|total|days|hours|minutes)\}\} (?:day|hour|minute|employee|request|file)s?\b/;

type Copy = { readonly [key: string]: string | Copy | readonly Copy[] };

function flatten(copy: Copy, path = ''): [string, string][] {
  return Object.entries(copy).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[path + key, value]] : flatten(value as Copy, `${path}${key}.`),
  );
}

const english = flatten(resources.en);
const arabic = new Map(flatten(resources.ar));
const counted = [
  ...new Set(english.filter(([key]) => FORM.test(key)).map(([key]) => key.replace(FORM, ''))),
];

describe('plural forms', () => {
  it.each(counted)('%s has one/other in English and all six forms in Arabic', (key) => {
    const keys = english.map(([name]) => name);
    expect(keys).toContain(`${key}_one`);
    expect(keys).toContain(`${key}_other`);
    for (const form of ARABIC_FORMS) expect(arabic.get(`${key}_${form}`), form).toBeTruthy();
  });

  it('never puts a value in front of a fixed English noun', () => {
    const fixed = english.filter(([key, text]) => !FORM.test(key) && NOUN_AFTER_VALUE.test(text));
    expect(fixed).toEqual([]);
  });
});

describe('counts on the home page', () => {
  const text = (locale: 'ar' | 'en', key: 'daysUnit' | 'dailyTarget' | 'lateNote', count: number) =>
    createI18n(locale).t(`attendance:${key}`, { count });

  it('uses the singular for one in English', () => {
    expect(text('en', 'daysUnit', 1)).toBe('day');
    expect(text('en', 'daysUnit', 14)).toBe('days');
    expect(text('en', 'dailyTarget', 1)).toBe('Daily target: 1 hour');
  });

  it('counts in Arabic', () => {
    expect([1, 3, 14, 100].map((count) => text('ar', 'daysUnit', count))).toEqual([
      'يوم',
      'أيام',
      'يومًا',
      'يوم',
    ]);
    expect(text('ar', 'dailyTarget', 8)).toBe('الهدف اليومي: 8 ساعات');
    expect(text('ar', 'lateNote', 2)).toBe('تأخرت دقيقتين عن موعد الحضور');
    expect(text('ar', 'lateNote', 5)).toBe('تأخرت 5 دقائق عن موعد الحضور');
  });
});
