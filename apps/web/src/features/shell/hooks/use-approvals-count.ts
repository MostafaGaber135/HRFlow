// Requests waiting for the signed-in reviewer, shown beside "Approvals" in the sidebar and the phone bar.
// Nothing is fetched for users who cannot review.
import { canAny } from '@/features/authorization/can';
import { usePendingCount } from '@/features/leave/api/leave-api';
import { permissionsForPath } from '../navigation';
import { useSignedInUser } from './use-signed-in-user';

export function useApprovalsCount(): number {
  const { user } = useSignedInUser();
  return usePendingCount(canAny(user.permissions, permissionsForPath('/approvals')));
}
