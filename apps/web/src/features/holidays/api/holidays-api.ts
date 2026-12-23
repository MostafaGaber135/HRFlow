// Server state for the company's holiday calendar: a year's holidays (everyone reads them, so the date pickers can
// name them), the next few, and the changes Company settings makes (co.set). A change refreshes what counts days:
// leave form options and balances, attendance and reports.
import {
  holidayBatchResultSchema,
  holidayListSchema,
  holidaySchema,
  type HolidayInput,
  type HolidayRow,
  type HolidayUpdate,
  type IsoDate,
} from '@hrflow/shared';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api-client';

const PATH = '/holidays';
export const HOLIDAYS_KEY = ['holidays'] as const;
const AFFECTED_KEYS = [HOLIDAYS_KEY, ['leave'], ['attendance'], ['reports']] as const;
/** Holidays change rarely; a page open for an hour still shows them right. */
const STALE_MS = 5 * 60_000;

const yearQuery = (year: number) => ({
  queryKey: [...HOLIDAYS_KEY, year],
  queryFn: () => apiRequest(`${PATH}?year=${String(year)}`, { schema: holidayListSchema }),
  staleTime: STALE_MS,
});

export function useHolidays(year: number) {
  return useQuery(yearQuery(year));
}

export function useUpcomingHolidays() {
  return useQuery({
    queryKey: [...HOLIDAYS_KEY, 'upcoming'],
    queryFn: () => apiRequest(`${PATH}/upcoming`, { schema: z.array(holidaySchema) }),
    staleTime: STALE_MS,
  });
}

export type HolidayNames = ReadonlyMap<IsoDate, { ar: string; en: string }>;

/** Date → name for the given years, for marking holidays in date pickers; empty until they load. */
export function useHolidayNames(years: readonly number[]): HolidayNames {
  const results = useQueries({ queries: [...new Set(years)].map(yearQuery) });
  const names = new Map<IsoDate, { ar: string; en: string }>();
  for (const result of results)
    for (const holiday of result.data?.items ?? []) names.set(holiday.date, holiday.name);
  return names;
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(AFFECTED_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

export function useAddHoliday() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: HolidayInput) =>
      apiRequest(PATH, { method: 'POST', body, schema: z.array(holidaySchema) }),
    onSuccess: refresh,
  });
}

export interface HolidayChange {
  id: string;
  /** True once the admin agreed to change approved leave; without it the server refuses (409). */
  confirm: boolean;
}

const pathOf = ({ id, confirm }: HolidayChange) => `${PATH}/${id}${confirm ? '?confirm=true' : ''}`;

export function useEditHoliday() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, confirm, ...body }: HolidayUpdate & HolidayChange) =>
      apiRequest(pathOf({ id, confirm }), { method: 'PUT', body, schema: holidaySchema }),
    onSuccess: refresh,
  });
}

export function useDeleteHoliday() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (change: HolidayChange) => apiRequest(pathOf(change), { method: 'DELETE' }),
    onSuccess: refresh,
  });
}

export function useAddOfficialHolidays() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (year: number) =>
      apiRequest(`${PATH}/official`, {
        method: 'POST',
        body: { year },
        schema: holidayBatchResultSchema,
      }),
    onSuccess: refresh,
  });
}

export function useImportHolidays() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (rows: HolidayRow[]) =>
      apiRequest(`${PATH}/import`, {
        method: 'POST',
        body: { rows },
        schema: holidayBatchResultSchema,
      }),
    onSuccess: refresh,
  });
}
