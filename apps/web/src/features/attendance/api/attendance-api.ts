// Server state for attendance: your day, check-in / check-out, your month on the calendar, your team's day and
// the home leave summary. Check-in sends only a location (and that a day off is known); the server sets the time and the status.
import {
  attendanceSummarySchema,
  leaveOverviewSchema,
  monthAttendanceSchema,
  teamAttendanceSchema,
  todayAttendanceSchema,
  type CheckInInput,
  type CheckOutInput,
  type TodayAttendance,
} from '@hrflow/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

export interface TeamFilters {
  q: string;
  date: string;
  departmentId: string;
  status: string;
}

export const ALL = 'all';

const ATTENDANCE_KEY = ['attendance'] as const;
const SUMMARY_REFRESH_MS = 60_000;

function teamPath(filters: TeamFilters): string {
  const params = new URLSearchParams();
  const keys: (keyof TeamFilters)[] = ['date', 'q', 'departmentId', 'status'];
  for (const key of keys) {
    const value = filters[key];
    if (value && value !== ALL) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/attendance/team?${query}` : '/attendance/team';
}

export function useTodayAttendance() {
  return useQuery({
    queryKey: [...ATTENDANCE_KEY, 'today'],
    queryFn: () => apiRequest('/attendance/today', { schema: todayAttendanceSchema }),
  });
}

export function useMonthAttendance(month: string | undefined) {
  return useQuery({
    queryKey: [...ATTENDANCE_KEY, 'month', month],
    queryFn: () =>
      apiRequest(`/attendance/month?month=${month ?? ''}`, { schema: monthAttendanceSchema }),
    enabled: month !== undefined,
    placeholderData: keepPreviousData,
  });
}

export function useTeamAttendance(filters: TeamFilters) {
  return useQuery({
    queryKey: [...ATTENDANCE_KEY, 'team', filters],
    queryFn: () => apiRequest(teamPath(filters), { schema: teamAttendanceSchema }),
    placeholderData: keepPreviousData,
  });
}

/** Today's head counts for the dashboard; refetched every minute while people arrive. */
export function useAttendanceSummary() {
  return useQuery({
    queryKey: [...ATTENDANCE_KEY, 'summary'],
    queryFn: () => apiRequest('/attendance/summary', { schema: attendanceSummarySchema }),
    refetchInterval: SUMMARY_REFRESH_MS,
  });
}

export function useLeaveOverview() {
  return useQuery({
    queryKey: ['leave', 'overview'],
    queryFn: () => apiRequest('/leave/overview', { schema: leaveOverviewSchema }),
  });
}

/** Both mutations answer with the new "today"; the calendar and team table are refetched. */
function useAttendanceMutation<Input>(mutationFn: (input: Input) => Promise<TodayAttendance>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (today) => {
      queryClient.setQueryData([...ATTENDANCE_KEY, 'today'], today);
      void queryClient.invalidateQueries({ queryKey: [...ATTENDANCE_KEY, 'month'] });
      void queryClient.invalidateQueries({ queryKey: [...ATTENDANCE_KEY, 'team'] });
      void queryClient.invalidateQueries({ queryKey: [...ATTENDANCE_KEY, 'summary'] });
    },
  });
}

export function useCheckIn() {
  return useAttendanceMutation((input: CheckInInput) =>
    apiRequest('/attendance/check-in', {
      method: 'POST',
      body: input,
      schema: todayAttendanceSchema,
    }),
  );
}

export function useCheckOut() {
  return useAttendanceMutation((input: CheckOutInput) =>
    apiRequest('/attendance/check-out', {
      method: 'POST',
      body: input,
      schema: todayAttendanceSchema,
    }),
  );
}
