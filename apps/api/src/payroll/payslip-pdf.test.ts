// What somebody sees who opens a payslip's PDF: long names whole, nothing on top of anything else, and the minus of a
// deduction where the Arabic payslip page has it.
import { buffer } from 'node:stream/consumers';
import { DEFAULT_PAYROLL_SETTINGS, type Locale, type Payslip } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { pdfPieces, type PdfPiece } from '../../test/support/pdf-text.js';
import { writePayslipPdf } from './payslip-pdf.js';

const PAGE = { width: 595, margin: 48 };
const BODY_SIZE = 11;
/** pdf.js rounds what it reads by less than this, in points. */
const ROUNDING = 0.5;
const LONG_NAME = 'Transport and parking allowance for visits to branches in Alexandria and Aswan';
const LONG_REASON = `Paid back after the review of ${'the overtime sheets of October, '.repeat(8)}see the mail`;

const PAYSLIP: Payslip = {
  id: '7a1f4e0c-3a55-4d0e-9a53-0f3f3f0c1a11',
  month: '2026-11',
  status: 'approved',
  approvedAt: '2026-12-01T09:00:00.000Z',
  own: true,
  snapshot: {
    name: { ar: 'أحمد محمد', en: 'Ahmed Mohamed' },
    employeeNumber: 'EMP-0001',
    jobTitle: 'Frontend developer',
    department: { ar: 'تقنية المعلومات', en: 'IT' },
    company: { ar: 'شركة النيل للحلول التقنية', en: 'Nile Tech Solutions' },
    salaryPiasters: 1_400_000,
    from: '2026-11-01',
    to: '2026-11-30',
    settings: DEFAULT_PAYROLL_SETTINGS,
    attendance: { attended: 19, late: 0, minutesLate: 0, absent: 3, leave: 0, daysOffWorked: 0 },
    days: [
      {
        date: '2026-11-08',
        reason: 'pendingNoBalance',
        outcome: 'deducted',
        percent: 100,
        minutesLate: 0,
        leaveType: 'annual',
        request: null,
      },
    ],
    deductedHundredths: 300,
    warnings: [],
  },
  lines: [
    {
      kind: 'base',
      amountPiasters: 1_400_000,
      details: { monthlyPiasters: 1_400_000, days: 30, divisor: 30 },
    },
    {
      kind: 'allowance',
      amountPiasters: 100_000,
      details: { name: 'Transport allowance', monthlyPiasters: 100_000, days: 30, divisor: 30 },
    },
    {
      kind: 'absence',
      amountPiasters: -140_000,
      details: { monthlyPiasters: 1_400_000, divisor: 30, hundredthsOfDay: 300 },
    },
  ],
  grossPiasters: 1_500_000,
  deductionsPiasters: 140_000,
  netPiasters: 1_360_000,
  shortfallPiasters: 0,
};

/** The same person with everything as long as the app allows it. */
const LONG_PAYSLIP: Payslip = {
  ...PAYSLIP,
  snapshot: {
    ...PAYSLIP.snapshot,
    name: { ar: 'عبد الرحمن '.repeat(9).trim(), en: 'Abdelrahman '.repeat(8).trim() },
    company: { ar: 'شركة النيل '.repeat(10).trim(), en: 'Nile Tech '.repeat(11).trim() },
  },
  lines: [
    ...PAYSLIP.lines,
    { kind: 'allowance', amountPiasters: 50_000, details: { name: LONG_NAME } },
    { kind: 'allowance', amountPiasters: 50_000, details: { name: 'Allowance'.repeat(8) } },
    { kind: 'recurringDeduction', amountPiasters: -1, details: { name: 'قسط سلفة '.repeat(8) } },
    { kind: 'adjustment', amountPiasters: 1_000_000_000, details: { reason: LONG_REASON } },
    { kind: 'deductionCap', amountPiasters: 140_000, details: {} },
  ],
};

const piecesOf = async (payslip: Payslip, locale: Locale) =>
  pdfPieces(await buffer(writePayslipPdf(payslip, locale)));

const sentence = (pieces: PdfPiece[]) =>
  pieces
    .map(({ text }) => text)
    .join(' ')
    .replace(/\s+/g, ' ');

/** The lines of every page from top to bottom, each with its pieces from left to right. */
function linesOf(pieces: PdfPiece[]): PdfPiece[][] {
  const lines = new Map<string, PdfPiece[]>();
  for (const piece of pieces) {
    const key = `${String(piece.page)} ${piece.y.toFixed(0)}`;
    lines.set(
      key,
      [...(lines.get(key) ?? []), piece].sort((a, b) => a.x - b.x),
    );
  }
  return [...lines.values()].sort(([a], [b]) =>
    a && b ? a.page - b.page || b.y - a.y : Number(Boolean(a)),
  );
}

describe('a payslip as a PDF', () => {
  it('writes the usual allowance whole and on one line in English', async () => {
    const lines = linesOf(await piecesOf(PAYSLIP, 'en')).map(sentence);
    expect(lines).toContain('Allowance: Transport allowance 1,000.00 EGP × 30 ÷ 30 1,000.00 EGP');
  });

  it('writes a long name and a long reason whole, on as many lines as they need', async () => {
    const text = sentence(await piecesOf(LONG_PAYSLIP, 'en'));
    expect(text).toContain(`Allowance: ${LONG_NAME}`);
    expect(text).toContain(LONG_REASON);
    expect(text).toContain('Returned: more than the salary earned');
    expect(text).toContain('Leave request waiting, the balance does not cover it');
    expect(text.replace(/ /g, '')).toContain('Allowance'.repeat(8));
    expect(text).not.toContain('…');
  });

  it.each(['ar', 'en'] as const)('keeps every line and column apart (%s)', async (locale) => {
    const lines = linesOf(await piecesOf(LONG_PAYSLIP, locale));
    for (const [index, line] of lines.entries()) {
      for (const [place, piece] of line.entries()) {
        const next = line[place + 1];
        expect(piece.x).toBeGreaterThan(PAGE.margin - ROUNDING);
        expect(piece.x + piece.width).toBeLessThan(PAGE.width - PAGE.margin + 1);
        if (next) expect(next.x).toBeGreaterThan(piece.x + piece.width - ROUNDING);
      }
      const [above, here] = [lines[index - 1]?.[0], line[0]];
      if (above && here && above.page === here.page)
        expect(above.y - here.y).toBeGreaterThan(BODY_SIZE);
    }
  });

  it.each(['ar', 'en'] as const)(
    'puts the minus of a deduction at the left of its number (%s)',
    async (locale) => {
      const lines = linesOf(await piecesOf(PAYSLIP, locale));
      const amounts = lines.map(sentence).filter((line) => line.includes('1,400.00'));
      // The line itself and the total of all deductions.
      expect(amounts).toHaveLength(2);
      for (const line of amounts) expect(line).toMatch(/(^|[^\d,.])-1,400\.00($|[^-])/);
    },
  );
});
