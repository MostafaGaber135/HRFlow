// Server state for leave: form options, My requests, one request, the approvals queue and its count, and every
// change. A change answers with the full request, which is cached; everything else about leave is refetched.
import {
  ATTACHMENT_FIELD,
  leaveFormOptionsSchema,
  leaveRequestDetailSchema,
  leaveRequestListSchema,
  pendingApprovalsSchema,
  pendingCountSchema,
  type LeaveRequestDetail,
  type LeaveRequestInput,
  type RequestStatus,
} from '@hrflow/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDownload, apiRequest } from '@/lib/api-client';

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

export function useLeaveRequest(id: string) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => apiRequest(`${REQUESTS}/${id}`, { schema: leaveRequestDetailSchema }),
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
    },
  });
}

const postRequest = (path: string, body?: unknown) =>
  apiRequest(path, { method: 'POST', body, schema: leaveRequestDetailSchema });

export interface NewLeave {
  input: LeaveRequestInput;
  file: File | null;
}

function toFormData({ input, file }: NewLeave): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(input)) form.set(name, value);
  if (file) form.set(ATTACHMENT_FIELD, file);
  return form;
}

export function useCreateLeave() {
  return useLeaveMutation((leave: NewLeave) => postRequest(REQUESTS, toFormData(leave)));
}

export function useSubmitDraft() {
  return useLeaveMutation((id: string) => postRequest(`${REQUESTS}/${id}/submit`));
}

export function useAddComment() {
  return useLeaveMutation(({ id, body }: { id: string; body: string }) =>
    postRequest(`${REQUESTS}/${id}/comments`, { body }),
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

/** Saves the attachment through a temporary object URL. */
export async function downloadAttachment(id: string, name: string): Promise<void> {
  const url = URL.createObjectURL(await apiDownload(`${REQUESTS}/${id}/attachment`));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
