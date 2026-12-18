// Server state for the leave rules part of the employee drawer: the sensitive details (pp.sens) and the annual
// leave account with HR's adjustments (lv.pol). Each is fetched only for someone who may see it.
import {
  employeeSensitiveSchema,
  leaveAccountSchema,
  type EmployeeSensitive,
  type LeaveAdjustmentInput,
} from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { EMPLOYEES_KEY } from './employees-api';

const sensitiveKey = (id: string) => [...EMPLOYEES_KEY, id, 'sensitive'] as const;
const accountKey = (id: string) => [...EMPLOYEES_KEY, id, 'leave-account'] as const;

export function useEmployeeSensitive(id: string, enabled: boolean) {
  return useQuery({
    queryKey: sensitiveKey(id),
    queryFn: () => apiRequest(`/employees/${id}/sensitive`, { schema: employeeSensitiveSchema }),
    enabled,
  });
}

export function useSaveEmployeeSensitive(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EmployeeSensitive) =>
      apiRequest(`/employees/${id}/sensitive`, {
        method: 'PUT',
        body: input,
        schema: employeeSensitiveSchema,
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(sensitiveKey(id), saved);
      // The entitlement depends on these details.
      void queryClient.invalidateQueries({ queryKey: accountKey(id) });
    },
  });
}

export function useLeaveAccount(id: string, enabled: boolean) {
  return useQuery({
    queryKey: accountKey(id),
    queryFn: () => apiRequest(`/employees/${id}/leave-account`, { schema: leaveAccountSchema }),
    enabled,
  });
}

export function useAdjustLeave(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LeaveAdjustmentInput) =>
      apiRequest(`/employees/${id}/leave-account/adjustments`, {
        method: 'POST',
        body: input,
        schema: leaveAccountSchema,
      }),
    onSuccess: (account) => {
      queryClient.setQueryData(accountKey(id), account);
    },
  });
}
