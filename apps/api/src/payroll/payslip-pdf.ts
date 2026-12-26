// One payslip as an A4 PDF, built only from what is stored with it. Uses the same page and fonts as the reports.
import {
  daysText,
  explainLine,
  formatMoney,
  lineLabel,
  PAYROLL_DAY_LABELS,
  type Locale,
  type Payslip,
  type PayslipLine,
} from '@hrflow/shared';
import { formatReportDate } from '../reports/report-document.js';
import { writePagedPdf, type PdfPage } from '../reports/report-pdf.js';

const SECTION_GAP = 16;
const TITLE_SIZE = 22;
const SECTION_SIZE = 14;
const NOTE_SIZE = 9;
/** Wide enough for "Allowance: Transport allowance" and "14,000.00 EGP ÷ 30 ÷ 480 × 15" on one line. */
const LINE_SHARES = [0.375, 0.385, 0.24];
const DAY_SHARES = [0.25, 0.55, 0.2];
const TOTAL_SHARES = [0.76, 0.24];

const LABELS = {
  ar: {
    title: 'قسيمة المرتب',
    draft: 'مسودة لم تُعتمد بعد',
    company: 'الشركة',
    employee: 'الموظف',
    jobTitle: 'المسمى الوظيفي',
    department: 'القسم',
    period: 'الفترة',
    salary: 'المرتب الشهري',
    earnings: 'المستحقات والخصومات',
    item: 'البند',
    how: 'طريقة الحساب',
    amount: 'المبلغ',
    gross: 'إجمالي المستحقات',
    deductions: 'إجمالي الخصومات',
    net: 'الصافي',
    shortfall: 'خصومات تزيد عن المستحق ولم تُخصم',
    days: 'الأيام المخصومة',
    date: 'اليوم',
    reason: 'السبب',
    part: 'قدر الخصم',
    minutes: 'دقيقة',
    note: 'الضريبة والتأمينات الاجتماعية تُدخلها الشركة يدويًا، ولا يحسبها HRFlow.',
  },
  en: {
    title: 'Payslip',
    draft: 'Draft, not approved yet',
    company: 'Company',
    employee: 'Employee',
    jobTitle: 'Job title',
    department: 'Department',
    period: 'Period',
    salary: 'Monthly salary',
    earnings: 'Pay and deductions',
    item: 'Item',
    how: 'How it was calculated',
    amount: 'Amount',
    gross: 'Total pay',
    deductions: 'Total deductions',
    net: 'Net pay',
    shortfall: 'Deductions above the pay, not taken',
    days: 'Deducted days',
    date: 'Day',
    reason: 'Reason',
    part: 'Deducted',
    minutes: 'min',
    note: 'Tax and social insurance are entered by the company by hand. HRFlow does not calculate them.',
  },
} as const;

/** "October 2026" or "أكتوبر 2026". */
export function monthTitle(month: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

function detailsOf({ snapshot }: Payslip, locale: Locale): [string, string][] {
  const labels = LABELS[locale];
  const period = [snapshot.from, snapshot.to].map((date) => formatReportDate(date, locale));
  return [
    [labels.company, snapshot.company[locale]],
    [labels.employee, `${snapshot.name[locale]} (${snapshot.employeeNumber})`],
    ...(snapshot.jobTitle ? [[labels.jobTitle, snapshot.jobTitle] as [string, string]] : []),
    ...(snapshot.department
      ? [[labels.department, snapshot.department[locale]] as [string, string]]
      : []),
    [labels.period, period.join(' – ')],
    [labels.salary, formatMoney(snapshot.salaryPiasters, locale)],
  ];
}

function drawDays(page: PdfPage, { snapshot }: Payslip, locale: Locale): void {
  const labels = LABELS[locale];
  const days = snapshot.days.filter((day) => day.outcome === 'deducted');
  if (days.length === 0) return;
  page.space(SECTION_GAP);
  page.ensureRoom(SECTION_SIZE * 2 + SECTION_GAP * 3);
  page.line(`${labels.days}: ${daysText(snapshot.deductedHundredths)}`, {
    size: SECTION_SIZE,
    weight: 'bold',
  });
  page.row([labels.date, labels.reason, labels.part], {
    weight: 'bold',
    filled: true,
    shares: DAY_SHARES,
  });
  for (const day of days)
    page.row(
      [
        formatReportDate(day.date, locale),
        PAYROLL_DAY_LABELS[locale][day.reason],
        day.percent > 0 ? daysText(day.percent) : `${String(day.minutesLate)} ${labels.minutes}`,
      ],
      { shares: DAY_SHARES },
    );
}

export function writePayslipPdf(payslip: Payslip, locale: Locale): NodeJS.ReadableStream {
  const labels = LABELS[locale];
  const title = `${labels.title} · ${monthTitle(payslip.month, locale)}`;
  // Dated by its approval, not by the download: an approved payslip is the same file every time.
  const createdAt = payslip.approvedAt ? new Date(payslip.approvedAt) : undefined;
  return writePagedPdf({ locale, title, createdAt }, (page) => {
    page.line(title, { size: TITLE_SIZE, weight: 'bold' });
    if (payslip.status !== 'approved') page.line(labels.draft, { weight: 'bold' });
    for (const [label, value] of detailsOf(payslip, locale)) page.line(`${label}: ${value}`);
    page.space(SECTION_GAP);
    page.row([labels.item, labels.how, labels.amount], {
      weight: 'bold',
      filled: true,
      shares: LINE_SHARES,
    });
    const lineRow = (line: PayslipLine) => [
      lineLabel(line, locale),
      explainLine(line, locale),
      formatMoney(line.amountPiasters, locale),
    ];
    for (const line of payslip.lines) page.row(lineRow(line), { shares: LINE_SHARES });
    page.space(SECTION_GAP);
    const totals: [string, number][] = [
      [labels.gross, payslip.grossPiasters],
      [labels.deductions, -payslip.deductionsPiasters],
      ...(payslip.shortfallPiasters > 0
        ? [[labels.shortfall, payslip.shortfallPiasters] as [string, number]]
        : []),
    ];
    for (const [label, amount] of totals)
      page.row([label, formatMoney(amount, locale)], { shares: TOTAL_SHARES });
    page.row([labels.net, formatMoney(payslip.netPiasters, locale)], {
      weight: 'bold',
      filled: true,
      shares: TOTAL_SHARES,
    });
    drawDays(page, payslip, locale);
    page.space(SECTION_GAP);
    page.line(labels.note, { size: NOTE_SIZE });
  });
}
