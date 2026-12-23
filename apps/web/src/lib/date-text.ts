// Dates as people type them: "14/12/2026", day first in both languages. Slashes appear while typing; Arabic digits,
// other separators and a pasted "2026-12-14" are understood too.
import type { IsoDate } from '@hrflow/shared';
import { splitDate } from './date-parts';

const GROUP_LENGTHS = [2, 2, 4] as const;
const ARABIC_ZEROS = [0x0660, 0x06f0];
const YEAR_FIRST = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/;
const DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const pad = (value: number) => String(value).padStart(2, '0');

function latinDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const zero = ARABIC_ZEROS.find((start) => code >= start && code < start + 10) ?? code;
    return String(code - zero);
  });
}

/** Digits past a group's length move on to the next one: "1412" is "14/12". */
function spread(groups: readonly string[]): string[] {
  const filled: string[] = [];
  let carry = '';
  GROUP_LENGTHS.forEach((length, index) => {
    const digits = carry + (groups[index] ?? '');
    filled.push(digits.slice(0, length));
    carry = digits.slice(length);
  });
  return filled;
}

/** What the box shows after typing `text` over `previous`; deleting never puts a slash back. */
export function typeDate(text: string, previous = ''): string {
  const clean = latinDigits(text)
    .replace(/[\s.\-–،,\\]+/g, '/')
    .replace(/[^\d/]/g, '')
    .replace(/\/{2,}/g, '/')
    .replace(/^\//, '');
  const [, year, month, day] = YEAR_FIRST.exec(clean) ?? [];
  if (year && month && day) return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
  if (text.length < previous.length) return clean;
  const groups = clean.split('/');
  const filled = spread(groups);
  const last = filled.findLastIndex((group) => group !== '');
  const shown = filled.slice(0, last + 1).join('/');
  const more = last >= 0 && last < 2 && filled[last]?.length === GROUP_LENGTHS[last];
  return more || (last < 2 && clean.endsWith('/') && last >= 0) ? `${shown}/` : shown;
}

/** The date a complete text names; '' while it is unfinished or no such day exists. */
export function parseDateText(text: string): IsoDate {
  const [, day, month, year] = DAY_FIRST.exec(text) ?? [];
  if (!day || !month || !year) return '';
  const date = `${year}-${pad(Number(month))}-${pad(Number(day))}`;
  const time = Date.parse(`${date}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(date) ? date : '';
}

export function dateText(date: IsoDate): string {
  const { day, month, year } = splitDate(date);
  return day && month && year ? `${pad(day)}/${pad(month)}/${String(year)}` : '';
}
