// Whether a row is the signed-in user's own account. The server refuses self-deactivation and self role
// changes (CANNOT_CHANGE_SELF); the screen uses this to not offer those actions in the first place.
import { useSessionStore } from '@/features/auth/session-store';

export function useIsSelf(): (employeeId: string | undefined) => boolean {
  const userId = useSessionStore((state) => state.session?.user.id);
  return (employeeId) => employeeId !== undefined && employeeId === userId;
}
