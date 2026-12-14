// Sign-in, sign-up and sign-out as TanStack Query mutations. Success stores the session in memory and
// moves to the user's first screen (or a safe ?redirect= target); sign-out also drops all cached data.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Session } from '@hrflow/shared';
import { homePathFor } from '@/features/shell/navigation';
import { signIn, signOut, signUp } from '../api/auth-api';
import { safeRedirectPath } from '../redirect';
import { useSessionStore } from '../session-store';

const FALLBACK_PATH = '/home';

function useEnterApp(redirect?: string) {
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);
  return (session: Session) => {
    setSession(session);
    const target =
      safeRedirectPath(redirect) ?? homePathFor(session.user.permissions) ?? FALLBACK_PATH;
    void navigate({ to: target });
  };
}

export function useSignIn(redirect?: string) {
  return useMutation({ mutationFn: signIn, onSuccess: useEnterApp(redirect) });
}

export function useSignUp() {
  return useMutation({ mutationFn: signUp, onSuccess: useEnterApp() });
}

export function useSignOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clearSession = useSessionStore((state) => state.clearSession);
  return useMutation({
    mutationFn: signOut,
    onSettled: () => {
      clearSession();
      queryClient.clear();
      void navigate({ to: '/login' });
    },
  });
}
