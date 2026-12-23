// The leave balances report as an .xlsx sheet, right-to-left in Arabic. Names are text cells (never formulas) and
// day counts and dates real values, as in the attendance workbook.
import type { LeaveBalanceReport } from '@hrflow/shared';
import writeExcelFile, { type Row } from 'write-excel-file/node';
import { date, header, heading, number, text } from './excel-cells.js';
import { REPORT_COLUMNS } from './report-columns.js';
import type { ReportLocale } from './report-document.js';

const NAME_WIDTH = 30;
const NUMBER_WIDTH = 16;

const LABELS = {
  ar: {
    sheet: 'أرصدة الإجازات',
    title: 'تقرير أرصدة الإجازات',
    basis: 'مبني على قانون العمل 14 لسنة 2025، في انتظار المراجعة القانونية',
    year: 'سنة الإجازات',
  },
  en: {
    sheet: 'Leave balances',
    title: 'Leave balances report',
    basis: 'Based on Labour Law 14 of 2025, pending legal review',
    year: 'Leave year',
  },
} as const;

export function writeLeaveBalanceExcel(
  report: LeaveBalanceReport,
  locale: ReportLocale,
): Promise<NodeJS.ReadableStream> {
  const labels = LABELS[locale];
  const columns = REPORT_COLUMNS[locale];
  const headings = [
    columns.employee,
    columns.department,
    columns.hireDate,
    columns.entitlement,
    columns.used,
    columns.available,
    columns.toSettle,
  ];
  const rows: Row[] = report.rows.map((row) => [
    text(row.employee.name[locale]),
    text(row.department ? row.department.name[locale] : columns.noDepartment),
    date(row.joinedOn),
    number(row.entitlementDays),
    number(row.usedDays),
    number(row.availableDays),
    number(row.toSettleDays),
  ]);
  const data: Row[] = [
    [heading(labels.title)],
    [text(labels.basis)],
    [text(labels.year), number(report.year)],
    [],
    headings.map(header),
    ...rows,
  ];
  return writeExcelFile([
    {
      sheet: labels.sheet,
      data,
      rightToLeft: locale === 'ar',
      columns: [
        { width: NAME_WIDTH },
        { width: NAME_WIDTH },
        ...headings.slice(2).map(() => ({ width: NUMBER_WIDTH })),
      ],
    },
  ]).toStream();
}
