import { describe, expect, it } from 'vitest';
import { formatDate, formatNumber, formatTime } from './format';

const demoMorning = new Date('2026-12-14T06:52:00Z');
const afternoon = new Date('2026-12-14T15:00:00Z');

describe('formatDate', () => {
  it('writes the Arabic month name with Western digits', () => {
    expect(formatDate(demoMorning, 'ar')).toBe('14 ديسمبر 2026');
  });

  it('writes the short English month', () => {
    expect(formatDate(demoMorning, 'en')).toBe('14 Dec 2026');
  });

  it('writes September as the design does (Sep, not Sept)', () => {
    expect(formatDate(new Date('2021-09-01T12:00:00Z'), 'en')).toBe('1 Sep 2021');
  });

  it('uses the Cairo date just after local midnight', () => {
    expect(formatDate(new Date('2026-12-13T22:30:00Z'), 'en')).toBe('14 Dec 2026');
  });
});

describe('formatTime', () => {
  it('uses a 12-hour clock with ص in Arabic', () => {
    expect(formatTime(demoMorning, 'ar')).toBe('08:52 ص');
  });

  it('uses م for the afternoon in Arabic', () => {
    expect(formatTime(afternoon, 'ar')).toBe('05:00 م');
  });

  it('uses AM/PM in English', () => {
    expect(formatTime(demoMorning, 'en')).toBe('08:52 AM');
    expect(formatTime(afternoon, 'en')).toBe('05:00 PM');
  });
});

describe('formatNumber', () => {
  it('keeps Western digits in Arabic', () => {
    expect(formatNumber(1250, 'ar')).toMatch(/^1.?250$/);
  });
});
