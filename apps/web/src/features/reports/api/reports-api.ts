// Server state for reports: the attendance report for the chosen filters, and its PDF and Excel files, which the
// server builds and streams.
import { attendanceReportSchema, type REPORT_RANGE_DAYS, type ReportFormat } from '@hrflow/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import type { AppLocale } from '@/i18n';
import { apiDownload, apiRequest } from '@/lib/api-client';
import { saveFile } from '@/lib/save-file';

export const ALL_DEPARTMENTS = 'all';

export interface ReportFilters {
  range: (typeof REPORT_RANGE_DAYS)[number];
  departmentId: string;
}

function queryOf({ range, departmentId }: ReportFilters): URLSearchParams {
  const params = new URLSearchParams({ range });
  if (departmentId !== ALL_DEPARTMENTS) params.set('departmentId', departmentId);
  return params;
}

export function useAttendanceReport(filters: ReportFilters) {
  return useQuery({
    queryKey: ['reports', 'attendance', filters],
    queryFn: () =>
      apiRequest(`/reports/attendance?${queryOf(filters).toString()}`, {
        schema: attendanceReportSchema,
      }),
    placeholderData: keepPreviousData,
  });
}

interface ReportExport {
  filters: ReportFilters;
  format: ReportFormat;
  locale: AppLocale;
  fileName: string;
}

export function useExportReport() {
  return useMutation({
    mutationFn: async ({ filters, format, locale, fileName }: ReportExport) => {
      const params = queryOf(filters);
      params.set('format', format);
      params.set('locale', locale);
      saveFile(await apiDownload(`/reports/attendance/export?${params.toString()}`), fileName);
    },
  });
}
