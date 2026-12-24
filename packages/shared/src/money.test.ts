// Amounts are exact piasters, and what people type and read is turned to and from them without a float.
import { describe, expect, it } from 'vitest';
import {
  divideRounded,
  formatMoney,
  MAX_AMOUNT_PIASTERS,
  parsePounds,
  toPoundsText,
} from './money.js';

describe('money', () => {
  it('divides in whole piasters, halves away from zero', () => {
    expect(divideRounded(1_000_000, 30)).toBe(33_333);
    expect(divideRounded(5, 2)).toBe(3);
    expect(divideRounded(-5, 2)).toBe(-3);
    expect(divideRounded(BigInt(MAX_AMOUNT_PIASTERS) * 31n, 31)).toBe(MAX_AMOUNT_PIASTERS);
  });

  it.each([
    ['12,000.50', 1_200_050],
    ['12000', 1_200_000],
    ['0.1', 10],
    ['١٢٬٠٠٠٫٥', 1_200_050],
    ['12.345', null],
    ['-5', null],
    ['1e3', null],
    ['', null],
    ['10000000.01', null],
  ])('reads %s', (text, piasters) => {
    expect(parsePounds(text)).toBe(piasters);
  });

  it('writes both languages with the same digits', () => {
    expect(formatMoney(1_200_050, 'en')).toBe('12,000.50 EGP');
    expect(formatMoney(1_200_050, 'ar')).toBe('12,000.50 ج.م');
    expect(formatMoney(-5, 'en')).toBe('\u200e-0.05 EGP');
    expect(toPoundsText(1_200_050)).toBe('12000.50');
  });
});
