// The month's workbook as it opens in Excel: every title, name and amount readable without widening a column.
import { buffer } from 'node:stream/consumers';
import {
  DEFAULT_PAYROLL_SETTINGS,
  type Locale,
  type PayrollRun,
  type PayrollRunPayslip,
} from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { unzip } from '../../test/support/unzip.js';
import { writePayrollExcel } from './payroll-excel.js';

const ID = '7a1f4e0c-3a55-4d0e-9a53-0f3f3f0c1a11';
const TITLE_ROW = 4;
const COLUMN_COUNT = 20;
/** Measured in Excel's own font: a line is 15 points high, and a bold letter of these titles takes at most 1.1 digits. */
const LINE_POINTS = 15;
const LETTER = 1.1;
/** What Excel keeps free in a cell, in digits. */
const CELL_ROOM = 1;
const LONG_NAME = 'Abdelrahman Mohamed Abdelmoneim Elsayed Abdelhamid';

function payslip(name: string, amountPiasters: number): PayrollRunPayslip {
  return {
    id: ID,
    userId: ID,
    snapshot: {
      name: { ar: name, en: name },
      employeeNumber: 'EMP-0001',
      jobTitle: null,
      department: null,
      company: { ar: 'شركة النيل', en: 'Nile' },
      salaryPiasters: amountPiasters,
      from: '2026-11-01',
      to: '2026-11-30',
      settings: DEFAULT_PAYROLL_SETTINGS,
      attendance: { attended: 0, late: 0, minutesLate: 0, absent: 0, leave: 0, daysOffWorked: 0 },
      days: [],
      deductedHundredths: 250,
      warnings: [],
    },
    lines: [
      { kind: 'base', amountPiasters, details: {} },
      { kind: 'absence', amountPiasters: -amountPiasters, details: {} },
    ],
    grossPiasters: amountPiasters,
    deductionsPiasters: amountPiasters,
    netPiasters: 0,
    shortfallPiasters: 0,
    taxPiasters: null,
    insurancePiasters: null,
    adjustments: [],
    waiveReasons: {},
  };
}

const runOf = (...payslips: PayrollRunPayslip[]): PayrollRun => ({
  id: ID,
  month: '2026-11',
  status: 'approved',
  approvedAt: '2026-12-01T09:00:00.000Z',
  totals: { people: payslips.length, grossPiasters: 0, deductionsPiasters: 0, netPiasters: 0 },
  calculatedAt: '2026-12-01T09:00:00.000Z',
  outdated: false,
  monthEnded: true,
  withoutSalary: [],
  payslips,
  suggestions: [],
});

async function open(run: PayrollRun, locale: Locale) {
  const files = unzip(await buffer(await writePayrollExcel(run, locale)));
  const sheet = files.get('xl/worksheets/sheet1.xml') ?? '';
  const texts = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)];
  const [, attributes = '', cells = ''] =
    new RegExp(`<row r="${String(TITLE_ROW)}"([^>]*)>(.*?)</row>`).exec(sheet) ?? [];
  const styles = [...(files.get('xl/styles.xml') ?? '').matchAll(/<xf (.*?)<\/xf>/g)];
  return {
    widths: [...sheet.matchAll(/<col [^>]*width="([\d.]+)"/g)].map(([, width]) => Number(width)),
    // Without a view of its own Excel makes the row lower on a scaled screen.
    titleHeight: sheet.includes('<sheetView ') ? Number(/ht="([\d.]+)"/.exec(attributes)?.[1]) : 0,
    titles: [...cells.matchAll(/ s="(\d+)" t="s"><v>(\d+)</g)].map(([, style, text]) => ({
      text: texts[Number(text)]?.[1] ?? '',
      wraps: styles[Number(style)]?.[1]?.includes('wrapText="1"') ?? false,
    })),
    numberIn: (cell: string) =>
      Number(new RegExp(`<c r="${cell}"[^>]*><v>([^<]*)</v>`).exec(sheet)?.[1]),
  };
}

/** The lines Excel breaks a title into in a column with room for this many letters. */
const linesOf = (title: string, letters: number): string[] =>
  title.split(' ').reduce<string[]>((lines, word) => {
    const longer = `${lines.at(-1) ?? ''} ${word}`.trim();
    return longer.length <= letters ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, []);

describe('the payroll workbook', () => {
  it.each(['ar', 'en'] as const)('shows every title whole (%s)', async (locale) => {
    const { widths, titles, titleHeight } = await open(runOf(payslip('Sara Ali', 100)), locale);
    expect(titles).toHaveLength(COLUMN_COUNT);
    expect(widths).toHaveLength(COLUMN_COUNT);
    for (const [index, { text, wraps }] of titles.entries()) {
      const letters = ((widths[index] ?? 0) - CELL_ROOM) / LETTER;
      const lines = linesOf(text, letters);
      expect(wraps).toBe(true);
      expect(lines.length * LINE_POINTS).toBeLessThanOrEqual(titleHeight);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(letters);
    }
  });

  it('gives long names and very large amounts all the room they need', async () => {
    const people = Array.from({ length: 60 }, () => payslip(LONG_NAME, 1_000_000_000));
    const { widths, numberIn } = await open(runOf(...people), 'en');
    const [, name = 0, , , base = 0, , absence = 0] = widths;
    expect(name).toBeGreaterThan(LONG_NAME.length);
    expect(base).toBeGreaterThan('600,000,000.00'.length);
    expect(absence).toBeGreaterThan('-600,000,000.00'.length);
    // Only the looks changed: the amounts are the stored ones, as numbers.
    expect([numberIn('D5'), numberIn('E5'), numberIn('G5')]).toEqual([2.5, 1e7, -1e7]);
    expect([numberIn('E65'), numberIn('G65')]).toEqual([6e8, -6e8]);
  });
});
