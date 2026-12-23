// Server state for the employees screen: the filtered list, the drawer's department and role options, and the
// add / edit / (de)activate mutations, which refresh the list when they succeed.
import {
  employeeFormOptionsSchema,
  employeeListSchema,
  employeeRowSchema,
  type EmployeeInput,
  type StepUpProof,
} from '@hrflow/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export interface EmployeeFilters {
  q: string;
  departmentId: string;
  role: string;
  status: string;
}

export const ALL = 'all';
export const EMPTY_FILTERS: EmployeeFilters = { q: '', departmentId: ALL, role: ALL, status: ALL };

export const EMPLOYEES_KEY = ['employees'] as const;

function listPath(filters: EmployeeFilters): string {
  const params = new URLSearchParams();
  const keys: (keyof EmployeeFilters)[] = ['q', 'departmentId', 'role', 'status'];
  for (const key of keys) {
    const value = filters[key];
    if (value && value !== ALL) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/employees?${query}` : '/employees';
}

export function useEmployees(filters: EmployeeFilters) {
  return useQuery({
    queryKey: [...EMPLOYEES_KEY, 'list', filters],
    queryFn: () => apiRequest(listPath(filters), { schema: employeeListSchema }),
    placeholderData: keepPreviousData,
  });
}

export function useEmployeeFormOptions(enabled = true) {
  return useQuery({
    queryKey: [...EMPLOYEES_KEY, 'form-options'],
    queryFn: () => apiRequest('/employees/form-options', { schema: employeeFormOptionsSchema }),
    staleTime: Infinity,
    enabled,
  });
}

function useRefreshEmployees() {
  const queryClient = useQueryClient();
  return () => {
    // Leave balances follow the hire date, and the approver follows the line manager (BUG-E6).
    void queryClient.invalidateQueries({ queryKey: ['leave'] });
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    void queryClient.invalidateQueries({ queryKey: ['reports'] });
    // Everything about people: the list, the open account, and the form's list of line managers.
    return queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
  };
}

/** Adds an employee when `id` is undefined, otherwise saves the edit. */
export function useSaveEmployee() {
  const refresh = useRefreshEmployees();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: EmployeeInput }) =>
      id
        ? apiRequest(`/employees/${id}`, {
            method: 'PATCH',
            body: input,
            schema: employeeRowSchema,
          })
        : apiRequest('/employees', { method: 'POST', body: input, schema: employeeRowSchema }),
    onSuccess: refresh,
  });
}

/** Mails the employee a link to choose a new password. */
export function useSendPasswordLink() {
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/employees/${id}/password-link`, { method: 'POST' }),
  });
}

export function useSetEmployeeActive() {
  const refresh = useRefreshEmployees();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      apiRequest(`/employees/${id}/${active ? 'activate' : 'deactivate'}`, {
        method: 'POST',
        schema: employeeRowSchema,
      }),
    onSuccess: refresh,
  });
}

/** The owner makes this admin the owner, with a code from their own mailbox. */
export function useTransferOwnership() {
  const refresh = useRefreshEmployees();
  return async (id: string, stepUp: StepUpProof) => {
    await apiRequest(`/employees/${id}/transfer-ownership`, { method: 'POST', body: { stepUp } });
    await refresh();
  };
}

/** A new invite e-mail; the link in the previous one stops working. */
export function useResendInvite() {
  const refresh = useRefreshEmployees();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/employees/${id}/invite`, { method: 'POST' }),
    onSuccess: refresh,
  });
}

/** Removes someone who has not accepted their invite. */
export function useCancelInvite() {
  const refresh = useRefreshEmployees();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/employees/${id}/invite`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}
