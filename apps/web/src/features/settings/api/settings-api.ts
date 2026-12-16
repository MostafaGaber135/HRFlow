// Server state for company settings. Working hours, the office and policies change what other screens show, so
// saving refetches attendance, leave and reports.
import { companySettingsSchema, type UpdateCompanySettings } from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

const PATH = '/company/settings';
const SETTINGS_KEY = ['company-settings'] as const;
const AFFECTED_KEYS = [['attendance'], ['leave'], ['reports']] as const;

export function useCompanySettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => apiRequest(PATH, { schema: companySettingsSchema }),
  });
}

export function useSaveCompanySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateCompanySettings) =>
      apiRequest(PATH, { method: 'PUT', body, schema: companySettingsSchema }),
    onSuccess: (settings) => {
      queryClient.setQueryData(SETTINGS_KEY, settings);
      for (const queryKey of AFFECTED_KEYS) void queryClient.invalidateQueries({ queryKey });
    },
  });
}
