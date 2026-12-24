// Server state for payroll (payroll.view, payroll.manage). Every change answers with the fresh run or person, which
// replaces what is on screen; other people's amounts are kept only while the page is open.
import {
  payrollPeopleSchema,
  payrollPersonSchema,
  payrollRunListSchema,
  payrollRunSchema,
  payrollSettingsSchema,
  type AdjustmentInput,
  type DayDecision,
  type ManualFields,
  type PayItemInput,
  type PayrollMonth,
  type PayrollRun,
  type PayrollSettings,
  type SalaryInput,
  type SuggestionAnswer,
} from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppLocale } from '@/i18n';
import { apiDownload, apiRequest } from '@/lib/api-client';
import { saveFile } from '@/lib/save-file';

const KEY = ['payroll'] as const;
const runKey = (id: string) => [...KEY, 'run', id];
const personKey = (id: string) => [...KEY, 'person', id];

export const usePayrollRuns = () =>
  useQuery({
    queryKey: [...KEY, 'runs'],
    queryFn: () => apiRequest('/payroll/runs', { schema: payrollRunListSchema }),
  });

export const usePayrollRun = (id: string) =>
  useQuery({
    queryKey: runKey(id),
    queryFn: () => apiRequest(`/payroll/runs/${id}`, { schema: payrollRunSchema }),
  });

export const usePayrollPeople = () =>
  useQuery({
    queryKey: [...KEY, 'people'],
    queryFn: () => apiRequest('/payroll/people', { schema: payrollPeopleSchema }),
  });

export const usePayrollPerson = (id: string) =>
  useQuery({
    queryKey: personKey(id),
    queryFn: () => apiRequest(`/payroll/people/${id}`, { schema: payrollPersonSchema }),
  });

export const usePayrollSettings = () =>
  useQuery({
    queryKey: [...KEY, 'settings'],
    queryFn: () => apiRequest('/payroll/settings', { schema: payrollSettingsSchema }),
  });

/** Everything else on the payroll pages may follow from a change: a draft becomes outdated, totals move. */
function useRefreshOthers() {
  const queryClient = useQueryClient();
  return (kept: readonly unknown[]) => {
    void queryClient.invalidateQueries({
      queryKey: KEY,
      predicate: ({ queryKey }) => queryKey.join() !== kept.join(),
    });
  };
}

export function useSavePayrollSettings() {
  const queryClient = useQueryClient();
  const refreshOthers = useRefreshOthers();
  const key = [...KEY, 'settings'];
  return useMutation({
    mutationFn: (body: PayrollSettings) =>
      apiRequest('/payroll/settings', { method: 'PUT', body, schema: payrollSettingsSchema }),
    onSuccess: (saved) => {
      queryClient.setQueryData(key, saved);
      refreshOthers(key);
    },
  });
}

export function useStartRun() {
  const queryClient = useQueryClient();
  const refreshOthers = useRefreshOthers();
  return useMutation({
    mutationFn: (month: PayrollMonth) =>
      apiRequest('/payroll/runs', { method: 'POST', body: { month }, schema: payrollRunSchema }),
    onSuccess: (run) => {
      queryClient.setQueryData(runKey(run.id), run);
      refreshOthers(runKey(run.id));
    },
  });
}

export function useDeleteRun(id: string) {
  const queryClient = useQueryClient();
  const refreshOthers = useRefreshOthers();
  return useMutation({
    mutationFn: () => apiRequest(`/payroll/runs/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: runKey(id) });
      refreshOthers(runKey(id));
    },
  });
}

/** One of the changes to a run: what it is and what it sends. */
export type RunChange =
  | { action: 'recalculate' | 'review' | 'reopen' }
  | { action: 'approve'; body: { confirm: boolean } }
  | { action: 'days'; body: DayDecision }
  | { action: 'manual'; body: ManualFields }
  | { action: 'adjustments'; body: AdjustmentInput }
  | { action: 'suggestions'; body: SuggestionAnswer }
  | { action: 'removeAdjustment'; id: string };

function requestOf(change: RunChange) {
  if (change.action === 'removeAdjustment')
    return { path: `adjustments/${change.id}`, method: 'DELETE' as const, body: undefined };
  const method = change.action === 'days' || change.action === 'manual' ? 'PUT' : 'POST';
  return { path: change.action, method, body: 'body' in change ? change.body : {} } as const;
}

export function useChangeRun(id: string) {
  const queryClient = useQueryClient();
  const refreshOthers = useRefreshOthers();
  return useMutation({
    mutationFn: (change: RunChange): Promise<PayrollRun> => {
      const { path, method, body } = requestOf(change);
      return apiRequest(`/payroll/runs/${id}/${path}`, { method, body, schema: payrollRunSchema });
    },
    onSuccess: (run) => {
      queryClient.setQueryData(runKey(id), run);
      refreshOthers(runKey(id));
    },
    // Somebody else changed or approved it meanwhile: show what is true now.
    onError: () => void queryClient.invalidateQueries({ queryKey: runKey(id) }),
  });
}

export type PersonChange =
  | { action: 'addSalary'; body: SalaryInput }
  | { action: 'removeSalary'; id: string }
  | { action: 'addItem'; body: PayItemInput }
  | { action: 'endItem'; id: string; body: { endsOn: string } }
  | { action: 'removeItem'; id: string }
  | { action: 'leavingDate'; body: { leftOn: string | null } };

function personRequestOf(change: PersonChange) {
  switch (change.action) {
    case 'addSalary':
      return { path: 'salaries', method: 'POST', body: change.body } as const;
    case 'addItem':
      return { path: 'items', method: 'POST', body: change.body } as const;
    case 'removeSalary':
      return { path: `salaries/${change.id}`, method: 'DELETE', body: undefined } as const;
    case 'removeItem':
      return { path: `items/${change.id}`, method: 'DELETE', body: undefined } as const;
    case 'endItem':
      return { path: `items/${change.id}/end`, method: 'PUT', body: change.body } as const;
    case 'leavingDate':
      return { path: 'leaving-date', method: 'PUT', body: change.body } as const;
  }
}

export function useChangePerson(id: string) {
  const queryClient = useQueryClient();
  const refreshOthers = useRefreshOthers();
  return useMutation({
    mutationFn: (change: PersonChange) => {
      const { path, method, body } = personRequestOf(change);
      const schema = payrollPersonSchema;
      return apiRequest(`/payroll/people/${id}/${path}`, { method, body, schema });
    },
    onSuccess: (person) => {
      queryClient.setQueryData(personKey(id), person);
      refreshOthers(personKey(id));
    },
  });
}

export function useExportRun() {
  return useMutation({
    mutationFn: async ({ run, locale }: { run: PayrollRun; locale: AppLocale }) => {
      const file = await apiDownload(`/payroll/runs/${run.id}/export?locale=${locale}`);
      saveFile(file, `payroll-${run.month}.xlsx`);
    },
  });
}
