// Mocked answers of the code flows: sign-up, sign-in of an unconfirmed person, forgotten passwords and invites.
// The right code is SAMPLE_CODE; every other one is refused.
import type { OtpChallenge, Session } from '@hrflow/shared';
import type { Route } from '@playwright/test';

export const SAMPLE_CODE = '482913';
export const WRONG_CODE = '000000';
export const CHALLENGE: OtpChallenge = {
  challengeId: '00000000-0000-4000-8000-0000000000c1',
  resendInSeconds: 60,
};
const PASS = 'one-time-pass-from-the-code-step';
/** Shaped like a real invite token (43 base64url characters); the mocked API knows it. */
export const INVITE_TOKEN = 'sample-invite-token-sample-invite-token-sam';
export const INVITED_EMAIL = 'mona.ibrahim@nile-tech.example';

const CODE_REQUESTS = [
  '/api/auth/sign-up',
  '/api/auth/password/forgot',
  '/api/auth/password/invite/code',
  '/api/auth/resend-code',
];

/** The invite's address, or LINK_INVALID for any other token. */
function inviteResponse(route: Route) {
  const { token } = route.request().postDataJSON() as { token: string };
  if (token !== INVITE_TOKEN)
    return json(route, 410, { error: 'Link expired.', code: 'LINK_INVALID' });
  return json(route, 200, { email: INVITED_EMAIL, expiresAt: '2026-12-20T09:00:00.000Z' });
}

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

export function codeFlowResponse(route: Route, path: string, session: Session) {
  if (CODE_REQUESTS.includes(path)) return json(route, 202, CHALLENGE);
  if (path === '/api/auth/code-mail') return json(route, 200, { mail: 'sent' });
  if (path === '/api/auth/password/invite') return inviteResponse(route);
  if (path === '/api/auth/password/reset') return route.fulfill({ status: 204 });
  if (path === '/api/auth/not-me') {
    const { token } = route.request().postDataJSON() as { token: string };
    return token === INVITE_TOKEN
      ? route.fulfill({ status: 204 })
      : json(route, 410, { error: 'Link expired.', code: 'LINK_INVALID' });
  }
  if (path !== '/api/auth/verify-email' && path !== '/api/auth/password/verify') return undefined;
  const { code } = route.request().postDataJSON() as { code: string };
  if (code !== SAMPLE_CODE) return json(route, 422, { error: 'Wrong code.', code: 'OTP_INVALID' });
  return json(route, 200, path.endsWith('verify-email') ? session : { token: PASS });
}
