// What is really inside the exported workbooks: numbers, percentages and dates as values Excel can calculate with,
// Arabic names whole, and never a formula.
import { inflateRawSync } from 'node:zlib';
import type { AttendanceReport, LeaveBalanceReport } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { writeLeaveBalanceExcel } from './leave-balance-excel.js';
import { toReportDocument } from './report-document.js';
import { writeReportExcel } from './report-excel.js';

const CENTRAL_ENTRY = 0x02014b50;
/** 2026-12-13 in Excel's day count. */
const DECEMBER_13 = 46369;

/** The files inside an .xlsx (a zip), by name. */
function unzip(archive: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  for (let at = 0; at < archive.length - 4; at += 1) {
    if (archive.readUInt32LE(at) !== CENTRAL_ENTRY) continue;
    const [size, nameLength] = [archive.readUInt32LE(at + 20), archive.readUInt16LE(at + 28)];
    const start = archive.readUInt32LE(at + 42);
    const name = archive.toString('utf8', at + 46, at + 46 + nameLength);
    const from = start + 30 + archive.readUInt16LE(start + 26) + archive.readUInt16LE(start + 28);
    const packed = archive.subarray(from, from + size);
    const stored = archive.readUInt16LE(at + 10) === 0;
    files.set(name, (stored ? packed : inflateRawSync(packed)).toString('utf8'));
  }
  return files;
}

async function read(stream: NodeJS.ReadableStream) {
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(Buffer.from(part));
  const files = unzip(Buffer.concat(parts));
  const strings = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)];
  return {
    texts: strings.map((match) => match[1]),
    sheet: (number: number) => files.get(`xl/worksheets/sheet${String(number)}.xml`) ?? '',
  };
}

/** The number in a cell; undefined when the cell holds text. */
const numberIn = (sheet: string, cell: string) => {
  const [, attributes = '', value] =
    new RegExp(`<c r="${cell}"([^>]*)><v>([^<]*)</v>`).exec(sheet) ?? [];
  return /t="(?!n")/.test(attributes) || value === undefined ? undefined : Number(value);
};

const NILE = {
  id: '7a1f4e0c-3a55-4d0e-9a53-0f3f3f0c1a11',
  name: { ar: 'إدارة الجودة (QA)', en: '=1+1' },
};

const ATTENDANCE: AttendanceReport = {
  scope: 'company',
  people: 2,
  from: '2026-12-13',
  to: '2026-12-14',
  departments: [NILE],
  department: null,
  withoutDepartment: false,
  attendanceRate: 91.3,
  absenceRate: 5,
  lateArrivals: 2,
  averageDailyHours: 7.5,
  daysOffWorked: 0,
  trend: [
    { date: '2026-12-13', rate: 80 },
    { date: '2026-12-14', rate: 91.3 },
  ],
  lateByDepartment: [{ department: NILE, count: 2 }],
  departmentSummary: [
    { department: NILE, people: 2, attendanceRate: 91.3, lateArrivals: 2, leaveDays: 0.5 },
  ],
};

const BALANCES: LeaveBalanceReport = {
  scope: 'company',
  year: 2026,
  settleWithinYears: 3,
  departments: [NILE],
  rows: [
    {
      employee: { id: NILE.id, name: { ar: 'عبد الرحمن أحمد', en: 'Abdelrahman Ahmed' } },
      department: NILE,
      joinedOn: '2026-12-13',
      entitlementDays: 15,
      proration: null,
      annualStartsOn: null,
      usedDays: 1.5,
      availableDays: 13.5,
      toSettleDays: 0,
    },
  ],
  totals: { people: 1, availableDays: 13.5, toSettleDays: 0, toSettlePeople: 0 },
};

describe('9d-C4 exported workbooks', () => {
  it('stores figures, percentages and dates as numbers, the trend from old to new', async () => {
    const { sheet } = await read(
      await writeReportExcel(toReportDocument(ATTENDANCE, 'Nile', 'en')),
    );
    expect(['B2', 'C2', 'D2', 'E2'].map((cell) => numberIn(sheet(2), cell))).toEqual([
      2, 0.913, 2, 0.5,
    ]);
    expect(['A2', 'B2', 'A3', 'B3'].map((cell) => numberIn(sheet(4), cell))).toEqual([
      DECEMBER_13,
      0.8,
      DECEMBER_13 + 1,
      0.913,
    ]);
  });

  it('stores the hire date and the day counts of the balances as numbers', async () => {
    const { sheet } = await read(await writeLeaveBalanceExcel(BALANCES, 'en'));
    expect(['C6', 'D6', 'E6', 'F6', 'G6'].map((cell) => numberIn(sheet(1), cell))).toEqual([
      DECEMBER_13,
      15,
      1.5,
      13.5,
      0,
    ]);
  });

  it('keeps Arabic names whole on right-to-left sheets, and "=1+1" a name', async () => {
    const arabic = await read(await writeLeaveBalanceExcel(BALANCES, 'ar'));
    expect(arabic.texts).toEqual(expect.arrayContaining(['عبد الرحمن أحمد', NILE.name.ar]));
    expect(arabic.sheet(1)).toContain('rightToLeft="1"');
    const english = await read(await writeReportExcel(toReportDocument(ATTENDANCE, 'Nile', 'en')));
    expect(english.texts).toContain('=1+1');
    expect(english.sheet(2)).not.toContain('<f>');
  });

  it('names the same column the same way in both workbooks', async () => {
    for (const locale of ['ar', 'en'] as const) {
      const attendance = await read(
        await writeReportExcel(toReportDocument(ATTENDANCE, 'Nile', locale)),
      );
      const balances = await read(await writeLeaveBalanceExcel(BALANCES, locale));
      expect(balances.texts).toContain(locale === 'ar' ? 'القسم' : 'Department');
      expect(attendance.texts).toContain(locale === 'ar' ? 'القسم' : 'Department');
    }
  });
});
