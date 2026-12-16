// Calls to /api/auth and the token source the API client uses. Refreshes are single-flight: concurrent
// 401s share one refresh request, and tabs take turns, because reusing a rotated token would end the session.
import {
  sessionSchema,
  sessionUserSchema,
  type Session,
  type ForgotPasswordInput,
  type PasswordResetInput,
  type SignInInput,
  type SignUpInput,
} from '@hrflow/shared';
import { ApiRequestError, apiRequest, connectTokenSource } from '@/lib/api-client';
import { useSessionStore } from '../session-store';
import { inTurn, reloadPage, showsSomeoneElse } from '../session-tabs';

const SESSION_OVER_STATUSES: readonly number[] = [401, 403];

export function signIn(input: SignInInput): Promise<Session> {
  return apiRequest('/auth/sign-in', {
    method: 'POST',
    body: input,
    schema: sessionSchema,
    authenticated: false,
  });
}

export function signUp(input: SignUpInput): Promise<Session> {
  return apiRequest('/auth/sign-up', {
    method: 'POST',
    body: input,
    schema: sessionSchema,
    authenticated: false,
  });
}

export function signOut(): Promise<undefined> {
  return apiRequest('/auth/sign-out', { method: 'POST', authenticated: false });
}

export function requestPasswordLink(input: ForgotPasswordInput): Promise<undefined> {
  return apiRequest('/auth/password/forgot', { method: 'POST', body: input, authenticated: false });
}

export function setPassword(input: PasswordResetInput): Promise<undefined> {
  return apiRequest('/auth/password/reset', { method: 'POST', body: input, authenticated: false });
}

export function fetchCurrentUser() {
  return apiRequest('/auth/me', { schema: sessionUserSchema });
}

/** The server's answer that nobody is signed in. A lost connection or a busy server says nothing about that. */
function isSessionOver(error: unknown): boolean {
  return error instanceof ApiRequestError && SESSION_OVER_STATUSES.includes(error.status);
}

let refreshInFlight: Promise<Session | null> | null = null;

async function refreshOnce(): Promise<Session | null> {
  try {
    const session = await apiRequest('/auth/refresh', {
      method: 'POST',
      schema: sessionSchema,
      authenticated: false,
    });
    // Somebody else signed in from another tab: start over instead of mixing two people's data.
    if (showsSomeoneElse(session.user.id)) reloadPage();
    useSessionStore.getState().setSession(session);
    return session;
  } catch (error) {
    if (!isSessionOver(error)) return null;
    const wasSignedIn = useSessionStore.getState().status === 'authenticated';
    useSessionStore.getState().clearSession();
    // The guard of the reloaded page leads to the sign-in page and back here afterwards.
    if (wasSignedIn) reloadPage();
    return null;
  }
}

/** Renews the session from the refresh cookie; resolves to null when the user must sign in again. */
export function refreshSession(): Promise<Session | null> {
  refreshInFlight ??= inTurn(refreshOnce).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Restores the session once per page load (the access token lives only in memory). */
export async function ensureSession(): Promise<Session | null> {
  const { status, session } = useSessionStore.getState();
  if (status === 'authenticated') return session;
  if (status === 'anonymous') return null;
  return refreshSession();
}

connectTokenSource({
  accessToken: () => useSessionStore.getState().session?.accessToken,
  refresh: async () => (await refreshSession())?.accessToken,
});
