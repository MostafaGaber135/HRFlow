// Requests waiting for the signed-in reviewer, shown beside "Approvals" in the sidebar and the phone bar.
// Nothing is fetched for users who cannot review.
import { useCan } from '@/features/authorization/can';
import { usePendingCount } from '@/features/leave/api/leave-api';

export function useApprovalsCount(): number {
  return usePendingCount(useCan('lv.team'));
}
