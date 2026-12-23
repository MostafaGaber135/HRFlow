// The report as labelled lines and tables in one language, shared by the PDF and Excel writers so both files
// always say the same thing.
import type { AttendanceReport, Bilingual, IsoDate } from '@hrflow/shared';

export type ReportLocale = 'ar' | 'en';

export interface ReportValue {
  value: number | null;
  /** '%' or nothing. */
  suffix: string;
}

export interface ReportFigure extends ReportValue {
  label: string;
}

export interface ReportTable {
  title: string;
  /** The label's heading, then one per value. */
  columns: string[];
  rows: { label: string; values: ReportValue[] }[];
}

export interface ReportDocument {
  locale: ReportLocale;
  title: string;
  details: { label: string; value: string }[];
  figures: ReportFigure[];
  tables: ReportTable[];
}

const LABELS = {
  ar: {
    title: 'تقرير الحضور',
    company: 'الشركة',
    period: 'الفترة',
    department: 'القسم',
    allDepartments: 'كل الأقسام',
    noDepartment: 'بدون قسم',
    people: 'الموظفون',
    directReports: 'من يتبعون مُصدِّر التقرير مباشرة',
    attendanceRate: 'متوسط نسبة الحضور',
    lateArrivals: 'مرات التأخير',
    absenceRate: 'نسبة الغياب',
    hours: 'متوسط ساعات العمل',
    daysOffWorked: 'أيام عمل في عطلات',
    trend: 'اتجاه نسبة الحضور',
    date: 'التاريخ',
    rate: 'نسبة الحضور',
    lateByDepartment: 'التأخير حسب القسم',
    lateCount: 'عدد مرات التأخير',
    summary: 'ملخص الأقسام',
    summaryColumns: ['القسم', 'الموظفون', 'نسبة الحضور', 'مرات التأخير', 'أيام الإجازة'],
  },
  en: {
    title: 'Attendance report',
    company: 'Company',
    period: 'Period',
    department: 'Department',
    allDepartments: 'All departments',
    noDepartment: 'No department',
    people: 'People',
    directReports: 'Direct reports of the person who exported it',
    attendanceRate: 'Avg. attendance rate',
    lateArrivals: 'Late arrivals',
    absenceRate: 'Absence rate',
    hours: 'Avg. daily hours',
    daysOffWorked: 'Days off worked',
    trend: 'Attendance trend',
    date: 'Date',
    rate: 'Attendance rate',
    lateByDepartment: 'Late arrivals by department',
    lateCount: 'Late arrivals',
    summary: 'Department summary',
    summaryColumns: ['Department', 'Employees', 'Attendance', 'Late arrivals', 'Leave days'],
  },
} as const;

const PERCENT = '%';

/** "14 ديسمبر 2026" or "14 Dec 2026", with Latin digits in both languages. */
export function formatReportDate(date: IsoDate, locale: ReportLocale): string {
  const formatter = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
    timeZone: 'UTC',
    day: 'numeric',
    month: locale === 'ar' ? 'long' : 'short',
    year: 'numeric',
  });
  const parts = formatter.formatToParts(new Date(`${date}T00:00:00Z`));
  const find = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${find('day')} ${find('month')} ${find('year')}`;
}

function detailsOf(report: AttendanceReport, companyName: string, locale: ReportLocale) {
  const labels = LABELS[locale];
  const dates = [report.from, report.to].map((date) => formatReportDate(date, locale));
  return [
    { label: labels.company, value: companyName },
    { label: labels.period, value: dates.join(' – ') },
    {
      label: labels.department,
      value: report.withoutDepartment
        ? labels.noDepartment
        : (report.department?.name[locale] ?? labels.allDepartments),
    },
    ...(report.scope === 'team' ? [{ label: labels.people, value: labels.directReports }] : []),
  ];
}

function figuresOf(report: AttendanceReport, locale: ReportLocale): ReportFigure[] {
  const labels = LABELS[locale];
  return [
    { label: labels.attendanceRate, value: report.attendanceRate, suffix: PERCENT },
    { label: labels.lateArrivals, value: report.lateArrivals, suffix: '' },
    { label: labels.absenceRate, value: report.absenceRate, suffix: PERCENT },
    { label: labels.hours, value: report.averageDailyHours, suffix: '' },
    { label: labels.daysOffWorked, value: report.daysOffWorked, suffix: '' },
  ];
}

function tablesOf(report: AttendanceReport, locale: ReportLocale): ReportTable[] {
  const labels = LABELS[locale];
  const nameOf = (department: { name: Bilingual } | null) =>
    department?.name[locale] ?? labels.noDepartment;
  return [
    {
      title: labels.summary,
      columns: [...labels.summaryColumns],
      rows: report.departmentSummary.map((row) => ({
        label: nameOf(row.department),
        values: [
          { value: row.people, suffix: '' },
          { value: row.attendanceRate, suffix: PERCENT },
          { value: row.lateArrivals, suffix: '' },
          { value: row.leaveDays, suffix: '' },
        ],
      })),
    },
    {
      title: labels.lateByDepartment,
      columns: [labels.department, labels.lateCount],
      rows: report.lateByDepartment.map(({ department, count }) => ({
        label: nameOf(department),
        values: [{ value: count, suffix: '' }],
      })),
    },
    {
      title: labels.trend,
      columns: [labels.date, labels.rate],
      rows: [...report.trend].reverse().map(({ date, rate }) => ({
        label: formatReportDate(date, locale),
        values: [{ value: rate, suffix: PERCENT }],
      })),
    },
  ];
}

export function toReportDocument(
  report: AttendanceReport,
  companyName: string,
  locale: ReportLocale,
): ReportDocument {
  return {
    locale,
    title: LABELS[locale].title,
    details: detailsOf(report, companyName, locale),
    figures: figuresOf(report, locale),
    tables: tablesOf(report, locale),
  };
}
