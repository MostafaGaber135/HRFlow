// The report as labelled lines: the department summary reaches the PDF and the Excel file with every column.
import type { AttendanceReport } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { toReportDocument } from './report-document.js';

const IT = { id: '7a1f4e0c-3a55-4d0e-9a53-0f3f3f0c1a11', name: { ar: 'التقنية', en: 'IT' } };
const REPORT: AttendanceReport = {
  scope: 'company',
  people: 3,
  from: '2026-12-08',
  to: '2026-12-14',
  departments: [IT],
  department: null,
  withoutDepartment: false,
  attendanceRate: 90,
  absenceRate: 5,
  lateArrivals: 2,
  averageDailyHours: 7.5,
  daysOffWorked: 1,
  trend: [
    { date: '2026-12-13', rate: 80 },
    { date: '2026-12-14', rate: 91.3 },
  ],
  lateByDepartment: [],
  departmentSummary: [
    { department: IT, people: 2, attendanceRate: 90, lateArrivals: 2, leaveDays: 3 },
    { department: null, people: 1, attendanceRate: null, lateArrivals: 0, leaveDays: 0 },
  ],
};

describe('9d-B6 toReportDocument', () => {
  it.each(['ar', 'en'] as const)('lists every department with its four figures (%s)', (locale) => {
    const [summary] = toReportDocument(REPORT, 'Nile', locale).tables;
    expect(summary?.columns).toHaveLength(5);
    expect(summary?.rows).toEqual([
      {
        label: IT.name[locale],
        values: [
          { value: 2, suffix: '' },
          { value: 90, suffix: '%' },
          { value: 2, suffix: '' },
          { value: 3, suffix: '' },
        ],
      },
      expect.objectContaining({ label: locale === 'ar' ? 'بدون قسم' : 'No department' }),
    ]);
    expect(summary?.rows[1]?.values[1]).toEqual({ value: null, suffix: '%' });
  });

  it('lists the trend from the oldest day to the newest, with the same headings as the summary', () => {
    const [summary, , trend] = toReportDocument(REPORT, 'Nile', 'en').tables;
    expect(trend?.rows.map(({ day, label }) => [day, label])).toEqual([
      ['2026-12-13', '13 Dec 2026'],
      ['2026-12-14', '14 Dec 2026'],
    ]);
    expect(summary?.columns).toContain(trend?.columns[1]);
  });

  it('BUG-D3 names the days off worked among the figures', () => {
    const { figures } = toReportDocument(REPORT, 'Nile', 'en');
    expect(figures).toContainEqual({ label: 'Days off worked', value: 1, suffix: '' });
  });
});
