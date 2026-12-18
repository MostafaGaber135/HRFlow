import { describe, expect, it } from 'vitest';
import {
  MAX_HOLIDAY_IMPORT_ROWS,
  fixedOfficialHolidays,
  holidayImportSchema,
  holidayInputSchema,
  parseHolidayCsv,
} from './holidays.js';

describe('fixedOfficialHolidays', () => {
  it('gives the seven fixed-date official holidays of the year, in order', () => {
    const dates = fixedOfficialHolidays(2027).map((row) => row.date);
    expect(dates).toEqual([
      '2027-01-07',
      '2027-01-25',
      '2027-04-25',
      '2027-05-01',
      '2027-06-30',
      '2027-07-23',
      '2027-10-06',
    ]);
  });

  it('names each one in Arabic and English', () => {
    for (const row of fixedOfficialHolidays(2026)) {
      expect(row.nameAr).not.toBe('');
      expect(row.nameEn).not.toBe('');
    }
  });
});

describe('holidayInputSchema', () => {
  const base = { from: '2027-03-20', nameAr: 'عيد الفطر', nameEn: 'Eid al-Fitr' };

  it.each([
    ['one day', {}, true],
    ['a few days', { to: '2027-03-22' }, true],
    ['seven days', { to: '2027-03-26' }, true],
    ['eight days', { to: '2027-03-27' }, false],
    ['ending before it starts', { to: '2027-03-19' }, false],
    ['without an Arabic name', { nameAr: ' ' }, false],
    ['without an English name', { nameEn: '' }, true],
  ])('%s: valid = %s', (_label, change, valid) => {
    expect(holidayInputSchema.safeParse({ ...base, ...change }).success).toBe(valid);
  });

  it('is a company holiday unless said otherwise', () => {
    expect(holidayInputSchema.parse(base).kind).toBe('company');
  });
});

describe('parseHolidayCsv', () => {
  it('reads rows with or without a header, quotes and a byte-order mark', () => {
    const text =
      '﻿date,name_ar,name_en\n2027-03-20,عيد الفطر,Eid al-Fitr\r\n\n2027-05-26,"وقفة عرفات, أول يوم","Arafat Day"\n';
    expect(parseHolidayCsv(text)).toEqual({
      rows: [
        { date: '2027-03-20', nameAr: 'عيد الفطر', nameEn: 'Eid al-Fitr' },
        { date: '2027-05-26', nameAr: 'وقفة عرفات, أول يوم', nameEn: 'Arafat Day' },
      ],
      errors: [],
    });
  });

  it('reports each bad line by its number and keeps the good ones', () => {
    const text = [
      '2027-02-30,يوم,Day',
      '2027-03-01,,Day',
      '2027-03-02,يوم,Day',
      '2027-03-02,يوم,Day',
      `2027-03-03,${'ع'.repeat(81)},Day`,
    ].join('\n');
    const result = parseHolidayCsv(text);
    expect(result.rows.map((row) => row.date)).toEqual(['2027-03-02']);
    expect(result.errors).toEqual([
      { line: 1, code: 'invalid_date' },
      { line: 2, code: 'missing_name' },
      { line: 4, code: 'duplicate_date' },
      { line: 5, code: 'name_too_long' },
    ]);
  });

  it(`stops after ${String(MAX_HOLIDAY_IMPORT_ROWS)} rows`, () => {
    const lines = Array.from({ length: MAX_HOLIDAY_IMPORT_ROWS + 1 }, (_, index) => {
      const date = new Date(Date.UTC(2027, 0, 1 + index)).toISOString().slice(0, 10);
      return `${date},يوم,Day`;
    });
    const result = parseHolidayCsv(lines.join('\n'));
    expect(result.rows).toHaveLength(MAX_HOLIDAY_IMPORT_ROWS);
    expect(result.errors).toEqual([{ line: MAX_HOLIDAY_IMPORT_ROWS + 1, code: 'too_many_rows' }]);
  });
});

describe('holidayImportSchema', () => {
  it('refuses the same date twice', () => {
    const row = { date: '2027-03-20', nameAr: 'عيد', nameEn: '' };
    expect(holidayImportSchema.safeParse({ rows: [row, row] }).success).toBe(false);
    expect(holidayImportSchema.safeParse({ rows: [row] }).success).toBe(true);
  });
});
