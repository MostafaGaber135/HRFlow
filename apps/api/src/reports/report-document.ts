// The report as labelled lines and tables in one language, shared by the PDF and Excel writers so both files
// always say the same thing.
import type { AttendanceReport, Bilingual, IsoDate } from '@hrflow/shared';
import { REPORT_COLUMNS } from './report-columns.js';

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
  /** Oldest day first in the trend. `day` is the date behind a label that is one, for Excel. */
  rows: { label: string; day?: IsoDate; values: ReportValue[] }[];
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
    people: 'الموظفون',
    directReports: 'من يتبعون مُصدِّر التقرير مباشرة',
    attendanceRate: 'متوسط نسبة الحضور',
    lateArrivals: 'مرات التأخير',
    absenceRate: 'نسبة الغياب',
    hours: 'متوسط ساعات العمل',
    daysOffWorked: 'أيام عمل في عطلات',
    trend: 'اتجاه نسبة الحضور',
    lateByDepartment: 'التأخير حسب القسم',
    summary: 'ملخص الأقسام',
  },
  en: {
    title: 'Attendance report',
    company: 'Company',
    period: 'Period',
    department: 'Department',
    allDepartments: 'All departments',
    people: 'People',
    directReports: 'Direct reports of the person who exported it',
    attendanceRate: 'Avg. attendance rate',
    lateArrivals: 'Late arrivals',
    absenceRate: 'Absence rate',
    hours: 'Avg. daily hours',
    daysOffWorked: 'Days off worked',
    trend: 'Attendance trend',
    lateByDepartment: 'Late arrivals by department',
    summary: 'Department summary',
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
        ? REPORT_COLUMNS[locale].noDepartment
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
  const columns = REPORT_COLUMNS[locale];
  const nameOf = (department: { name: Bilingual } | null) =>
    department?.name[locale] ?? columns.noDepartment;
  return [
    {
      title: labels.summary,
      columns: [
        columns.department,
        columns.employees,
        columns.attendanceRate,
        columns.lateArrivals,
        columns.leaveDays,
      ],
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
      columns: [columns.department, columns.lateArrivals],
      rows: report.lateByDepartment.map(({ department, count }) => ({
        label: nameOf(department),
        values: [{ value: count, suffix: '' }],
      })),
    },
    {
      title: labels.trend,
      columns: [columns.date, columns.attendanceRate],
      rows: report.trend.map(({ date, rate }) => ({
        label: formatReportDate(date, locale),
        day: date,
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
