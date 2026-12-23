// Server state for notifications: the unread count (refetched every minute and on window focus), the latest
// notifications, and marking as read or clearing them.
import { notificationListSchema, unreadCountSchema } from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

const NOTIFICATIONS = '/notifications';
/** Other features refresh the bell with this key after the server marked notices read. */
export const NOTIFICATIONS_KEY = ['notifications'] as const;
const UNREAD_REFRESH_MS = 60_000;

export function useUnreadCount(): number {
  const query = useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'unread-count'],
    queryFn: () => apiRequest(`${NOTIFICATIONS}/unread-count`, { schema: unreadCountSchema }),
    refetchInterval: UNREAD_REFRESH_MS,
  });
  return query.data?.unread ?? 0;
}

/** Fetched again each time the panel opens. */
export function useNotifications() {
  return useQuery({
    queryKey: [...NOTIFICATIONS_KEY, 'list'],
    queryFn: () => apiRequest(NOTIFICATIONS, { schema: notificationListSchema }),
    refetchOnMount: 'always',
  });
}

function useNotificationMutation<Input>(mutationFn: (input: Input) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
}

export function useMarkRead() {
  return useNotificationMutation((id: string) =>
    apiRequest(`${NOTIFICATIONS}/${id}/read`, { method: 'POST' }),
  );
}

export function useMarkAllRead() {
  return useNotificationMutation(() => apiRequest(`${NOTIFICATIONS}/read-all`, { method: 'POST' }));
}

/** Brings back what the last clear hid. */
export function useRestoreNotifications() {
  return useNotificationMutation(() => apiRequest(`${NOTIFICATIONS}/restore`, { method: 'POST' }));
}

export function useClearNotifications() {
  return useNotificationMutation(() => apiRequest(NOTIFICATIONS, { method: 'DELETE' }));
}
