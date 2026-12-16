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

const CODE_REQUESTS = ['/api/auth/sign-up', '/api/auth/password/forgot', '/api/auth/resend-code'];

function json(route: Route, status: number, body: unknown) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

export function codeFlowResponse(route: Route, path: string, session: Session) {
  if (CODE_REQUESTS.includes(path)) return json(route, 202, CHALLENGE);
  if (path === '/api/auth/password/reset') return route.fulfill({ status: 204 });
  if (path !== '/api/auth/verify-email' && path !== '/api/auth/password/verify') return undefined;
  const { code } = route.request().postDataJSON() as { code: string };
  if (code !== SAMPLE_CODE) return json(route, 422, { error: 'Wrong code.', code: 'OTP_INVALID' });
  return json(route, 200, path.endsWith('verify-email') ? session : { token: PASS });
}
