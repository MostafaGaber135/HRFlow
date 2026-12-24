// Money is a whole number of piasters everywhere: stored, sent and added up. Pounds exist only in what people read and
// type. divideRounded(1_000_000, 30) → 33_333; no float ever holds an amount.
import { z } from 'zod';
import type { Locale } from './locale.js';

export const PIASTERS_PER_POUND = 100;
/** Ten million pounds a month, far above any salary; it keeps every product inside exact integers. */
export const MAX_AMOUNT_PIASTERS = 1_000_000_000;

export const amountSchema = z.number().int().min(0).max(MAX_AMOUNT_PIASTERS);
export const signedAmountSchema = z
  .number()
  .int()
  .min(-MAX_AMOUNT_PIASTERS)
  .max(MAX_AMOUNT_PIASTERS);

/** numerator ÷ denominator to the nearest whole number, halves away from zero, in exact integer steps. */
export function divideRounded(numerator: bigint | number, denominator: bigint | number): number {
  const top = BigInt(numerator);
  const bottom = BigInt(denominator);
  const size = top < 0n ? -top : top;
  const rounded = (size * 2n + bottom) / (bottom * 2n);
  return Number(top < 0n ? -rounded : rounded);
}

const ARABIC_ZERO = 0x0660;
const MONEY_TEXT = /^(\d+)(?:\.(\d{1,2}))?$/;

/** "12,000.50" (or Arabic digits) → 1200050; null when it is not an amount with at most two decimals. */
export function parsePounds(text: string): number | null {
  const plain = text
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - ARABIC_ZERO))
    .replace(/٫/g, '.')
    .replace(/[,٬\s]/g, '');
  const match = MONEY_TEXT.exec(plain);
  if (!match) return null;
  const [, pounds = '', fraction = ''] = match;
  const piasters = Number(pounds) * PIASTERS_PER_POUND + Number(fraction.padEnd(2, '0'));
  return piasters <= MAX_AMOUNT_PIASTERS ? piasters : null;
}

/** 1200050 → "12000.50", for a text field. */
export function toPoundsText(piasters: number): string {
  const size = Math.abs(piasters);
  const fraction = String(size % PIASTERS_PER_POUND).padStart(2, '0');
  return `${piasters < 0 ? '-' : ''}${String(Math.floor(size / PIASTERS_PER_POUND))}.${fraction}`;
}

/** 1200050 → "12,000.50 EGP" or "12,000.50 ج.م"; a minus sign stays at the number's left in both. */
export function formatMoney(piasters: number, locale: Locale): string {
  const [pounds = '', fraction = ''] = toPoundsText(Math.abs(piasters)).split('.');
  const grouped = pounds.replace(/\B(?=(\d{3})+$)/g, ',');
  return `${piasters < 0 ? '\u200e-' : ''}${grouped}.${fraction} ${locale === 'ar' ? 'ج.م' : 'EGP'}`;
}
