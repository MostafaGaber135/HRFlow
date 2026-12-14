// Unread notification count for the bell and the phone bar, from GET /api/notifications/unread-count.
// Refetched every minute and on window focus; the notifications panel itself arrives in phase 7.
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { apiRequest } from '@/lib/api-client';

const UNREAD_REFRESH_MS = 60_000;
const unreadSchema = z.object({ unread: z.number().int().nonnegative() });

export function useUnreadCount(): number {
  const query = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => apiRequest('/notifications/unread-count', { schema: unreadSchema }),
    refetchInterval: UNREAD_REFRESH_MS,
  });
  return query.data?.unread ?? 0;
}
