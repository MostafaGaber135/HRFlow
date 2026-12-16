// Entering and leaving the app, shared by sign-in, sign-up and the code step. Entering stores the session in memory and
// moves to the user's first screen (or a safe ?redirect= target); sign-out also drops all cached data.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { OtpCheckInput, Session } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { homePathFor } from '@/features/shell/navigation';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { errorKey } from '@/lib/known-error';
import { signOut, verifyEmail } from '../api/auth-api';
import { safeRedirectPath } from '../redirect';
import { useSessionStore } from '../session-store';
import { announceSession } from '../session-tabs';

const FALLBACK_PATH = '/home';
const FIRST_SERVER_ERROR_STATUS = 500;

export function useEnterApp(redirect?: string) {
  const navigate = useNavigate();
  const setSession = useSessionStore((state) => state.setSession);
  return (session: Session) => {
    setSession(session);
    announceSession(session.user.id);
    const target =
      safeRedirectPath(redirect) ?? homePathFor(session.user.permissions) ?? FALLBACK_PATH;
    void navigate({ to: target });
  };
}

/** Confirms an address with the code from the e-mail and enters the app. */
export function useConfirmEmail(redirect?: string) {
  const enterApp = useEnterApp(redirect);
  return async (input: OtpCheckInput) => {
    enterApp(await verifyEmail(input));
  };
}

/** The request may not have arrived: the cookie would sign the person in again on the next visit. */
function mayStillBeSignedIn(error: unknown): boolean {
  if (!(error instanceof ApiRequestError)) return false;
  return error.status === 0 || error.status >= FIRST_SERVER_ERROR_STATUS;
}

export function useSignOut() {
  const { t } = useTranslation('errors');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clearSession = useSessionStore((state) => state.clearSession);
  return useMutation({
    mutationFn: signOut,
    onSettled: (_data, error) => {
      if (mayStillBeSignedIn(error)) {
        notify.danger(t(errorKey(error)));
        return;
      }
      clearSession();
      announceSession(null);
      queryClient.clear();
      void navigate({ to: '/login' });
    },
  });
}
