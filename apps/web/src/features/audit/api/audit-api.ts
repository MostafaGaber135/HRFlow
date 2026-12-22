// Server state of the activity log: one page of entries for the filters on screen, and the people to filter by.
// It is read again whenever the page opens, so a change made a moment ago is there.
import {
  auditActorsSchema,
  auditPageSchema,
  type AuditAction,
  type AuditEntity,
  type IsoDate,
} from '@hrflow/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export const ALL = 'all';

export interface AuditFilters {
  /** A person's id, "system", or everyone. */
  actor: string;
  entity: AuditEntity | typeof ALL;
  action: AuditAction | typeof ALL;
  from: IsoDate;
  to: IsoDate;
}

export const NO_FILTERS: AuditFilters = { actor: ALL, entity: ALL, action: ALL, from: '', to: '' };

export function isFiltered(filters: AuditFilters): boolean {
  return Object.values(filters).some((value) => value !== '' && value !== ALL);
}

function queryOf(filters: AuditFilters, page: number): string {
  const chosen = Object.entries(filters).filter(([, value]) => value !== '' && value !== ALL);
  return new URLSearchParams([...chosen, ['page', String(page)]] as string[][]).toString();
}

export function useAuditPage(filters: AuditFilters, page: number) {
  return useQuery({
    queryKey: ['audit', 'page', filters, page],
    queryFn: () => apiRequest(`/audit?${queryOf(filters, page)}`, { schema: auditPageSchema }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

export function useAuditActors() {
  return useQuery({
    queryKey: ['audit', 'actors'],
    queryFn: () => apiRequest('/audit/actors', { schema: auditActorsSchema }),
  });
}
