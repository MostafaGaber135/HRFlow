// Whether the signed-in person is a visitor of the public demo. The server refuses what a visitor may not do; this
// only keeps fields that would lead nowhere off the screen.
import { useSessionStore } from '@/features/auth/session-store';

export function isDemoSession(): boolean {
  return useSessionStore.getState().session?.user.demo === true;
}

export function useIsDemo(): boolean {
  return useSessionStore((state) => state.session?.user.demo === true);
}
