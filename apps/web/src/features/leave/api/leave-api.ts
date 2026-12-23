// Server state for leave: form options, My requests, one request, the approvals queue and its count, and every
// change. A change answers with the full request, which is cached; everything else about leave is refetched.
import {
  ATTACHMENT_FIELD,
  leaveFormOptionsSchema,
  leaveRequestDetailSchema,
  leaveRequestListSchema,
  myLeaveBalancesSchema,
  pendingApprovalsSchema,
  pendingCountSchema,
  type LeaveDraftInput,
  type LeaveRequestDetail,
  type LeaveRequestInput,
  type RequestStatus,
} from '@hrflow/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NOTIFICATIONS_KEY } from '@/features/notifications/api/notifications-api';
import { apiRequest } from '@/lib/api-client';

export type StatusFilter = RequestStatus | 'all';

const LEAVE_KEY = ['leave'] as const;
const REQUESTS = '/leave/requests';
const APPROVALS = '/leave/approvals';
const COUNT_REFRESH_MS = 60_000;

const detailKey = (id: string) => [...LEAVE_KEY, 'detail', id] as const;

export function useLeaveFormOptions() {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'form-options'],
    queryFn: () => apiRequest(`${REQUESTS}/form-options`, { schema: leaveFormOptionsSchema }),
  });
}

export function useMyBalances() {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'balances'],
    queryFn: () => apiRequest('/leave/balances', { schema: myLeaveBalancesSchema }),
  });
}

export function useMyRequests(status: StatusFilter) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'mine', status],
    queryFn: () =>
      apiRequest(status === 'all' ? REQUESTS : `${REQUESTS}?status=${status}`, {
        schema: leaveRequestListSchema,
      }),
    placeholderData: keepPreviousData,
  });
}

/** Opening a request reads its notices on the server, so the bell is asked again. */
export function useLeaveRequest(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: detailKey(id),
    queryFn: async () => {
      const request = await apiRequest(`${REQUESTS}/${id}`, { schema: leaveRequestDetailSchema });
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      return request;
    },
  });
}

export function usePendingApprovals() {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'approvals'],
    queryFn: () => apiRequest(APPROVALS, { schema: pendingApprovalsSchema }),
  });
}

/** Requests waiting for the signed-in reviewer, for the menu; refetched every minute. */
export function usePendingCount(enabled: boolean): number {
  const query = useQuery({
    queryKey: [...LEAVE_KEY, 'approvals', 'count'],
    queryFn: () => apiRequest(`${APPROVALS}/count`, { schema: pendingCountSchema }),
    refetchInterval: COUNT_REFRESH_MS,
    enabled,
  });
  return query.data?.pending ?? 0;
}

function useLeaveMutation<Input>(mutationFn: (input: Input) => Promise<LeaveRequestDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (request) => {
      queryClient.setQueryData(detailKey(request.id), request);
    },
    // After a refusal too: "already reviewed" means the lists on screen are out of date.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: LEAVE_KEY });
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
    },
  });
}

const postRequest = (path: string, body?: unknown) =>
  apiRequest(path, { method: 'POST', body, schema: leaveRequestDetailSchema });

export interface SavedLeave {
  input: LeaveRequestInput;
  file: File | null;
  /** The draft being edited; a new request without it. */
  draft?: { id: string; savedFile: LeaveDraftInput['savedFile'] };
}

function toFormData({ input, file, draft }: SavedLeave): FormData {
  const form = new FormData();
  const fields = draft ? { ...input, savedFile: draft.savedFile } : input;
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  if (file) form.set(ATTACHMENT_FIELD, file);
  return form;
}

export function useSaveLeave() {
  return useLeaveMutation((leave: SavedLeave) =>
    apiRequest(leave.draft ? `${REQUESTS}/${leave.draft.id}` : REQUESTS, {
      method: leave.draft ? 'PUT' : 'POST',
      body: toFormData(leave),
      schema: leaveRequestDetailSchema,
    }),
  );
}

export function useWithdrawRequest() {
  return useLeaveMutation((id: string) => postRequest(`${REQUESTS}/${id}/withdraw`));
}

/** Leaves the page first (`onSuccess` of the caller), then forgets the draft and refetches the lists. */
export function useDiscardDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`${REQUESTS}/${id}`, { method: 'DELETE' }),
    onSettled: (_result, _error, id) => {
      queryClient.removeQueries({ queryKey: detailKey(id), type: 'inactive' });
      void queryClient.invalidateQueries({
        queryKey: LEAVE_KEY,
        predicate: ({ queryKey }) => queryKey[1] !== 'detail',
      });
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
}

export function useSubmitDraft() {
  return useLeaveMutation((id: string) => postRequest(`${REQUESTS}/${id}/submit`));
}

export function useAddComment() {
  return useLeaveMutation(({ id, body }: { id: string; body: string }) =>
    postRequest(`${REQUESTS}/${id}/comments`, { body }),
  );
}

export function useDeleteComment() {
  return useLeaveMutation(({ id, commentId }: { id: string; commentId: string }) =>
    apiRequest(`${REQUESTS}/${id}/comments/${commentId}`, {
      method: 'DELETE',
      schema: leaveRequestDetailSchema,
    }),
  );
}

export interface LeaveDecision {
  id: string;
  outcome: 'approve' | 'reject';
  comment: string;
}

export function useDecideLeave() {
  return useLeaveMutation(({ id, outcome, comment }: LeaveDecision) =>
    postRequest(`${APPROVALS}/${id}/${outcome}`, { comment }),
  );
}
