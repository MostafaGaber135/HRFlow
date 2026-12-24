// Server state for a person's own pay: "My month", their approved payslips, and a payslip's PDF.
import { myMonthSchema, myPayslipsSchema, payslipSchema, type Payslip } from '@hrflow/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import type { AppLocale } from '@/i18n';
import { apiDownload, apiRequest } from '@/lib/api-client';
import { saveFile } from '@/lib/save-file';

/** Without a month: the current one. */
export const useMyMonth = (month: string | undefined) =>
  useQuery({
    queryKey: ['my-pay', 'month', month ?? 'current'],
    queryFn: () =>
      apiRequest(`/me/month${month ? `?month=${month}` : ''}`, { schema: myMonthSchema }),
    placeholderData: keepPreviousData,
  });

export const useMyPayslips = () =>
  useQuery({
    queryKey: ['my-pay', 'payslips'],
    queryFn: () => apiRequest('/me/payslips', { schema: myPayslipsSchema }),
  });

export const usePayslip = (id: string) =>
  useQuery({
    queryKey: ['my-pay', 'payslip', id],
    queryFn: () => apiRequest(`/payslips/${id}`, { schema: payslipSchema }),
  });

export function usePayslipPdf() {
  return useMutation({
    mutationFn: async ({ payslip, locale }: { payslip: Payslip; locale: AppLocale }) => {
      const file = await apiDownload(`/payslips/${payslip.id}/pdf?locale=${locale}`);
      saveFile(file, `payslip-${payslip.month}.pdf`);
    },
  });
}
