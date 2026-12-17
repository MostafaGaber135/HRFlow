// Server state for the company's departments (co.set): the list with head counts, and adding, renaming and deleting.
// A change refreshes everything that names departments: the employee list and form, attendance and reports.
import {
  departmentListSchema,
  departmentSchema,
  type DepartmentInput,
  type DepartmentSummary,
} from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

const PATH = '/departments';
export const DEPARTMENTS_KEY = ['departments'] as const;
const AFFECTED_KEYS = [DEPARTMENTS_KEY, ['employees'], ['attendance'], ['reports']] as const;

export function useDepartments() {
  return useQuery({
    queryKey: DEPARTMENTS_KEY,
    queryFn: () => apiRequest(PATH, { schema: departmentListSchema }),
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(AFFECTED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useAddDepartment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: DepartmentInput): Promise<DepartmentSummary> =>
      apiRequest(PATH, { method: 'POST', body, schema: departmentSchema }),
    onSuccess: refresh,
  });
}

export function useRenameDepartment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, ...body }: DepartmentInput & { id: string }) =>
      apiRequest(`${PATH}/${id}`, { method: 'PATCH', body, schema: departmentSchema }),
    onSuccess: refresh,
  });
}

/** `unassign` is sent only after the person confirmed that the department's people lose it. */
export function useDeleteDepartment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, unassign }: { id: string; unassign: boolean }) =>
      apiRequest(`${PATH}/${id}${unassign ? '?unassign=true' : ''}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}
