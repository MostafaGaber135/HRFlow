import { describe, expect, it } from 'vitest';
import {
  dialCode,
  examplePhone,
  formatPhone,
  nationalPhone,
  normalizePhone,
  phoneCountryOf,
  phoneSchema,
} from './phone.js';

describe('normalizePhone', () => {
  it('reads both Egyptian forms as one E.164 number', () => {
    expect(normalizePhone('01000000001')).toBe('+201000000001');
    expect(normalizePhone('+20 1000000001')).toBe('+201000000001');
    expect(normalizePhone('+20 100 000 0001')).toBe('+201000000001');
  });

  it('refuses landlines, short numbers and text', () => {
    for (const value of ['0220000001', '0100123456', '010012345678', 'call me', ''])
      expect(normalizePhone(value)).toBeNull();
  });

  it('follows the chosen country for numbers without a plus', () => {
    expect(normalizePhone('0500000001', 'SA')).toBe('+966500000001');
    expect(normalizePhone('0500000001')).toBeNull();
  });
});

describe('phoneSchema (the API and the forms)', () => {
  it('keeps empty, stores E.164 and refuses numbers without a country code', () => {
    expect(phoneSchema.parse('')).toBe('');
    expect(phoneSchema.parse(' +20 100 000 0001 ')).toBe('+201000000001');
    expect(phoneSchema.safeParse('01000000001').success).toBe(false);
    expect(phoneSchema.safeParse('+20 220000001').success).toBe(false);
  });
});

describe('display helpers', () => {
  it('gives the dial code, an example, the country and a readable form', () => {
    expect(dialCode('EG')).toBe('+20');
    expect(examplePhone('EG')).toMatch(/^01/);
    expect(phoneCountryOf('+966500000001')).toBe('SA');
    expect(formatPhone('+201000000001')).toBe('+20 10 00000001');
    expect(formatPhone('old value')).toBe('old value');
    expect(nationalPhone('+201000000001')).toBe('010 00000001');
  });
});
