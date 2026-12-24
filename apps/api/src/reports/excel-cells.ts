// The cells every exported workbook is made of. Numbers, percentages and dates are real values, so Excel can sum, sort
// and chart them; names are always text cells, so a department called "=1+1" is never a formula.
import { PIASTERS_PER_POUND, type IsoDate } from '@hrflow/shared';

const HEADER_FILL = '#E8E8FD';
/** Excel shows at most this many decimals and drops the ones that are not needed. */
const PLAIN_FORMAT = 'General';
const PERCENT_FORMAT = '0.0%';
const DATE_FORMAT = 'dd/mm/yyyy';
const PERCENT = 100;
/** Enough digits for 91.3% to be stored as 0.913, not 0.9129999999. */
const FRACTION_DIGITS = 6;

export const text = (value: string) => ({ type: String, value });
export const heading = (value: string) => ({ ...text(value), fontWeight: 'bold' as const });
export const header = (value: string) => ({ ...heading(value), backgroundColor: HEADER_FILL });
export const number = (value: number) => ({ type: Number, value, format: PLAIN_FORMAT });
/** 91.3 is stored as 0.913 and shown as 91.3%. */
export const percent = (value: number) => ({
  type: Number,
  value: Number((value / PERCENT).toFixed(FRACTION_DIGITS)),
  format: PERCENT_FORMAT,
});
/** Whole piasters as pounds, "12,000.50"; only the file holds a decimal, nothing is calculated from it. */
export const money = (piasters: number) => ({
  type: Number,
  value: piasters / PIASTERS_PER_POUND,
  format: '#,##0.00',
});
export const date = (value: IsoDate) => ({
  type: Date,
  value: new Date(`${value}T00:00:00Z`),
  format: DATE_FORMAT,
  align: 'left' as const,
});
