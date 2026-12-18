// Server state for reports: the attendance report for the chosen filters, and its PDF and Excel files, which the
// server builds and streams.
import {
  attendanceReportSchema,
  leaveBalanceReportSchema,
  type REPORT_RANGE_DAYS,
  type ReportFormat,
} from '@hrflow/shared';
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

export interface LeaveBalanceFilters {
  departmentId: string;
  toSettleOnly: boolean;
}

function leaveBalanceQueryOf({ departmentId, toSettleOnly }: LeaveBalanceFilters): URLSearchParams {
  const params = new URLSearchParams({ toSettleOnly: String(toSettleOnly) });
  if (departmentId !== ALL_DEPARTMENTS) params.set('departmentId', departmentId);
  return params;
}

/** Leave balances per employee for this leave year (rp.view; a manager sees their direct reports). */
export function useLeaveBalanceReport(filters: LeaveBalanceFilters) {
  return useQuery({
    queryKey: ['reports', 'leave-balances', filters],
    queryFn: () =>
      apiRequest(`/reports/leave-balances?${leaveBalanceQueryOf(filters).toString()}`, {
        schema: leaveBalanceReportSchema,
      }),
    placeholderData: keepPreviousData,
  });
}

interface LeaveBalanceExport {
  filters: LeaveBalanceFilters;
  locale: AppLocale;
  fileName: string;
}

export function useExportLeaveBalances() {
  return useMutation({
    mutationFn: async ({ filters, locale, fileName }: LeaveBalanceExport) => {
      const params = leaveBalanceQueryOf(filters);
      params.set('locale', locale);
      saveFile(await apiDownload(`/reports/leave-balances/export?${params.toString()}`), fileName);
    },
  });
}
