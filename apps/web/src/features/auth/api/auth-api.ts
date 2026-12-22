// Calls to /api/auth and the token source the API client uses. Refreshes are single-flight: concurrent
// 401s share one refresh request, and tabs take turns, because reusing a rotated token would end the session.
import {
  otpChallengeSchema,
  passwordPassSchema,
  sessionSchema,
  sessionUserSchema,
  signInResultSchema,
  type ForgotPasswordInput,
  type OtpChallenge,
  type OtpCheckInput,
  type OtpResendInput,
  type PasswordPass,
  type PasswordResetInput,
  type SignInAlertInput,
  type Session,
  type SignInInput,
  type SignInResult,
  type SignUpInput,
  inviteDetailsSchema,
  type InviteCodeRequest,
  type InviteDetails,
  type InviteLookup,
  otpMailStateSchema,
  type OtpMailState,
} from '@hrflow/shared';
import { ApiRequestError, apiRequest, connectTokenSource, readCsrfCookie } from '@/lib/api-client';
import { useSessionStore } from '../session-store';
import { inTurn, reloadPage, showsSomeoneElse } from '../session-tabs';

const SESSION_OVER_STATUSES: readonly number[] = [401, 403];

const send = { method: 'POST', authenticated: false } as const;

export function signIn(input: SignInInput): Promise<SignInResult> {
  return apiRequest('/auth/sign-in', { ...send, body: input, schema: signInResultSchema });
}

/** Sends a code; the account exists once `verifyEmail` confirms it. */
export function signUp(input: SignUpInput): Promise<OtpChallenge> {
  return apiRequest('/auth/sign-up', { ...send, body: input, schema: otpChallengeSchema });
}

export function verifyEmail(input: OtpCheckInput): Promise<Session> {
  return apiRequest('/auth/verify-email', { ...send, body: input, schema: sessionSchema });
}

export function resendCode(input: OtpResendInput): Promise<OtpChallenge> {
  return apiRequest('/auth/resend-code', { ...send, body: input, schema: otpChallengeSchema });
}

/** Whether the e-mail with the latest code went out, failed, or still waits in the queue. */
export function codeMailState(input: OtpResendInput): Promise<OtpMailState> {
  return apiRequest('/auth/code-mail', { ...send, body: input, schema: otpMailStateSchema });
}

/** Without a session there is nothing to end, and the server would refuse; its "no session" answer means the same. */
export async function signOut(): Promise<undefined> {
  if (!readCsrfCookie()) return;
  try {
    await apiRequest('/auth/sign-out', { method: 'POST', authenticated: false });
  } catch (error) {
    if (!isSessionOver(error)) throw error;
  }
}

export function requestPasswordCode(input: ForgotPasswordInput): Promise<OtpChallenge> {
  return apiRequest('/auth/password/forgot', { ...send, body: input, schema: otpChallengeSchema });
}

/** Whose invite a link is; answers LINK_INVALID once it was replaced, used or expired. */
export function lookUpInvite(input: InviteLookup): Promise<InviteDetails> {
  return apiRequest('/auth/password/invite', { ...send, body: input, schema: inviteDetailsSchema });
}

export function requestInviteCode(input: InviteCodeRequest): Promise<OtpChallenge> {
  return apiRequest('/auth/password/invite/code', {
    ...send,
    body: input,
    schema: otpChallengeSchema,
  });
}

export function confirmPasswordCode(input: OtpCheckInput): Promise<PasswordPass> {
  return apiRequest('/auth/password/verify', { ...send, body: input, schema: passwordPassSchema });
}

export function setPassword(input: PasswordResetInput): Promise<undefined> {
  return apiRequest('/auth/password/reset', { ...send, body: input });
}

/** "This wasn't me": ends every session and locks the password; answers LINK_INVALID once used or expired. */
export function disownSignIn(input: SignInAlertInput): Promise<undefined> {
  return apiRequest('/auth/not-me', { ...send, body: input });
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
