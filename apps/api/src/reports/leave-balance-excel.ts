// The leave balances report as an .xlsx sheet, right-to-left in Arabic. Names are text cells (never formulas) and
// day counts real numbers, as in the attendance workbook.
import type { LeaveBalanceReport } from '@hrflow/shared';
import writeExcelFile, { type Row } from 'write-excel-file/node';
import type { ReportLocale } from './report-document.js';

const NAME_WIDTH = 30;
const NUMBER_WIDTH = 16;
const HEADER_FILL = '#E8E8FD';

const LABELS = {
  ar: {
    sheet: 'أرصدة الإجازات',
    title: 'تقرير أرصدة الإجازات',
    basis: 'مبني على قانون العمل 14 لسنة 2025، في انتظار المراجعة القانونية',
    year: 'سنة الإجازات',
    columns: ['الموظف', 'القسم', 'تاريخ التعيين', 'الاستحقاق', 'المستخدم', 'المتاح', 'للتسوية'],
    noDepartment: 'بدون قسم',
  },
  en: {
    sheet: 'Leave balances',
    title: 'Leave balances report',
    basis: 'Based on Labour Law 14 of 2025, pending legal review',
    year: 'Leave year',
    columns: [
      'Employee',
      'Department',
      'Joined on',
      'Entitlement',
      'Used',
      'Available',
      'To settle',
    ],
    noDepartment: 'No department',
  },
} as const;

const text = (value: string) => ({ type: String, value });
const number = (value: number) => ({ type: Number, value });
const header = (value: string) => ({
  ...text(value),
  fontWeight: 'bold' as const,
  backgroundColor: HEADER_FILL,
});

export function writeLeaveBalanceExcel(
  report: LeaveBalanceReport,
  locale: ReportLocale,
): Promise<NodeJS.ReadableStream> {
  const labels = LABELS[locale];
  const rows: Row[] = report.rows.map((row) => [
    text(row.employee.name[locale]),
    text(row.department ? row.department.name[locale] : labels.noDepartment),
    text(row.joinedOn),
    number(row.entitlementDays),
    number(row.usedDays),
    number(row.availableDays),
    number(row.toSettleDays),
  ]);
  const data: Row[] = [
    [{ ...text(labels.title), fontWeight: 'bold' as const }],
    [text(labels.basis)],
    [text(labels.year), number(report.year)],
    [],
    labels.columns.map(header),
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
        ...labels.columns.slice(2).map(() => ({ width: NUMBER_WIDTH })),
      ],
    },
  ]).toStream();
}
