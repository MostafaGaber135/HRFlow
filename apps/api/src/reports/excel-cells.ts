// The cells every exported workbook is made of. Numbers, percentages and dates are real values, so Excel can sum, sort
// and chart them; names are always text cells, so a department called "=1+1" is never a formula.
import { PIASTERS_PER_POUND, type IsoDate } from '@hrflow/shared';
import type { CellObject, Value } from 'write-excel-file/node';

const HEADER_FILL = '#E8E8FD';
/** Excel shows at most this many decimals and drops the ones that are not needed. */
const PLAIN_FORMAT = 'General';
const PERCENT_FORMAT = '0.0%';
const DATE_FORMAT = 'dd/mm/yyyy';
const PERCENT = 100;
/** Enough digits for 91.3% to be stored as 0.913, not 0.9129999999. */
const FRACTION_DIGITS = 6;
/** Excel measures a column in digits: a letter takes up to this much of one, and a cell keeps some room free. */
const LETTER_WIDTH = 1.2;
const CELL_ROOM = 2;
/** One line of Excel's 11-point text, in points. */
const LINE_POINTS = 15;
/** A title takes at most this many lines; a longer one makes its column wider. */
const TITLE_LINES = 3;
/** In a sheet that says nothing about its view, Excel divides a row's height by the screen's scaling (125%, 200%). */
const VIEW = { zoomScale: 1 };
const AMOUNT_TEXT = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2 });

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

const widthOf = (text: string) => Math.ceil(text.length * LETTER_WIDTH) + CELL_ROOM;

/** A name or an amount as Excel shows it: "1,234,567.50". */
function shownText(value: Value | undefined): string {
  if (typeof value === 'number') return AMOUNT_TEXT.format(value);
  return typeof value === 'string' ? value : '';
}

/** The lines a title takes in a column of this width, broken between words as Excel does it. */
function linesIn(width: number, title: string): number {
  let [lines, line] = [1, ''];
  for (const word of title.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    const breaks = line !== '' && widthOf(longer) > width;
    if (breaks) lines += 1;
    line = breaks ? word : longer;
  }
  return lines;
}

export interface TableColumn {
  title: string;
  leastWidth: number;
}

/** A table that is readable as it opens: columns as wide as what stands in them, long titles on several lines. */
export function readableTable(
  columns: readonly TableColumn[],
  rows: readonly (CellObject | null)[][],
) {
  const widths = columns.map(({ title, leastWidth }, index) => {
    const texts = [...title.split(' '), ...rows.map((row) => shownText(row[index]?.value))];
    let width = Math.max(leastWidth, ...texts.map(widthOf));
    while (linesIn(width, title) > TITLE_LINES) width += 1;
    return { title, width };
  });
  const lines = Math.max(...widths.map(({ title, width }) => linesIn(width, title)));
  const layout = { wrap: true, alignVertical: 'center' as const, height: lines * LINE_POINTS };
  const titles = columns.map(({ title }) => ({ ...header(title), ...layout }));
  const sheetColumns = widths.map(({ width }) => ({ width }));
  return { rows: [titles, ...rows], options: { ...VIEW, columns: sheetColumns } };
}
