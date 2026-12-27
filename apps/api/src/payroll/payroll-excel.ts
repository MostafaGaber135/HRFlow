// The month's summary for the accountant: one row per person and a total, with real numbers. Right-to-left in Arabic.
import {
  ACCOUNTANT_NOTE,
  PAYSLIP_LINE_LABELS,
  type Locale,
  type PayrollRun,
  type PayrollRunPayslip,
  type PayslipLineKind,
} from '@hrflow/shared';
import writeExcelFile, { type Row } from 'write-excel-file/node';
import { heading, money, number, readableTable, text } from '../reports/excel-cells.js';
import { REPORT_COLUMNS } from '../reports/report-columns.js';
import { monthTitle } from './payslip-pdf.js';

/** Longer names and amounts make their column wider. */
const NAME_WIDTH = 28;
const NUMBER_WIDTH = 17;
const HUNDRED = 100;

const LABELS = {
  ar: {
    title: 'ملخص المرتبات',
    draft: 'مسودة لم تُعتمد بعد',
    note: 'المبالغ بالجنيه المصري. لا يحسب HRFlow الضريبة ولا التأمينات الاجتماعية.',
    number: 'رقم الموظف',
    allowances: 'البدلات',
    deductedDays: 'الأيام المخصومة',
    gross: 'إجمالي المستحقات',
    deductions: 'إجمالي الخصومات',
    net: 'الصافي',
    shortfall: 'خصومات لم تُخصم',
    adjustments: 'التسويات',
    recurring: 'الخصومات الشهرية',
    total: 'الإجمالي',
  },
  en: {
    title: 'Payroll summary',
    draft: 'Draft, not approved yet',
    note: 'Amounts in Egyptian pounds. HRFlow does not calculate tax or social insurance.',
    number: 'Employee number',
    allowances: 'Allowances',
    deductedDays: 'Deducted days',
    gross: 'Total pay',
    deductions: 'Total deductions',
    net: 'Net pay',
    shortfall: 'Deductions not taken',
    adjustments: 'Adjustments',
    recurring: 'Monthly deductions',
    total: 'Total',
  },
} as const;

type Column = [heading: string, amount: (payslip: PayrollRunPayslip) => number];

function columnsOf(locale: Locale): Column[] {
  const labels = LABELS[locale];
  const lines = PAYSLIP_LINE_LABELS[locale];
  const sumOf =
    (...kinds: PayslipLineKind[]) =>
    (payslip: PayrollRunPayslip) =>
      payslip.lines
        .filter((line) => kinds.includes(line.kind))
        .reduce((total, line) => total + line.amountPiasters, 0);
  return [
    [lines.base, sumOf('base')],
    [labels.allowances, sumOf('allowance')],
    [lines.absence, sumOf('absence', 'deductionCap')],
    [lines.unpaidLeave, sumOf('unpaidLeave')],
    [lines.sickLeave, sumOf('sickLeave')],
    [lines.maternityLeave, sumOf('maternityLeave')],
    [lines.lateness, sumOf('lateness')],
    [labels.recurring, sumOf('recurringDeduction')],
    [labels.adjustments, sumOf('adjustment')],
    [`${lines.tax} (${ACCOUNTANT_NOTE[locale]})`, sumOf('tax')],
    [`${lines.insurance} (${ACCOUNTANT_NOTE[locale]})`, sumOf('insurance')],
    [lines.rounding, sumOf('rounding')],
    [labels.gross, (payslip) => payslip.grossPiasters],
    [labels.deductions, (payslip) => -payslip.deductionsPiasters],
    [labels.shortfall, (payslip) => payslip.shortfallPiasters],
    [labels.net, (payslip) => payslip.netPiasters],
  ];
}

export function writePayrollExcel(run: PayrollRun, locale: Locale): Promise<NodeJS.ReadableStream> {
  const labels = LABELS[locale];
  const common = REPORT_COLUMNS[locale];
  const columns = columnsOf(locale);
  const rows = run.payslips.map((payslip) => [
    text(payslip.snapshot.employeeNumber),
    text(payslip.snapshot.name[locale]),
    text(payslip.snapshot.department?.[locale] ?? common.noDepartment),
    number(payslip.snapshot.deductedHundredths / HUNDRED),
    ...columns.map(([, amount]) => money(amount(payslip))),
  ]);
  const days = run.payslips.reduce((sum, { snapshot }) => sum + snapshot.deductedHundredths, 0);
  const totals = columns.map(([, amount]) => ({
    ...money(run.payslips.reduce((sum, payslip) => sum + amount(payslip), 0)),
    fontWeight: 'bold' as const,
  }));
  const table = readableTable(
    [
      { title: labels.number, leastWidth: NUMBER_WIDTH },
      { title: common.employee, leastWidth: NAME_WIDTH },
      { title: common.department, leastWidth: NAME_WIDTH },
      { title: labels.deductedDays, leastWidth: NUMBER_WIDTH },
      ...columns.map(([title]) => ({ title, leastWidth: NUMBER_WIDTH })),
    ],
    [...rows, [heading(labels.total), null, null, number(days / HUNDRED), ...totals]],
  );
  const data: Row[] = [
    [heading(`${labels.title} · ${monthTitle(run.month, locale)}`)],
    ...(run.status === 'approved' ? [] : [[heading(labels.draft)]]),
    [text(labels.note)],
    [],
    ...table.rows,
  ];
  return writeExcelFile([
    { sheet: run.month, data, rightToLeft: locale === 'ar', ...table.options },
  ]).toStream();
}
