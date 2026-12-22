// Limits that count only failures, every 429 with its real wait, one question about the
// code mail, and a clear answer for deactivated accounts that gives nothing away to people who guess.
import {
  AUTH_COOKIE_NAMES,
  type ApiError,
  type OtpChallenge,
  type OtpMailState,
  type StepUpAction,
} from '@hrflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  codeFor,
  codesSentTo,
  createTestApp,
  signUpCompany,
  signUpInput,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

const QUARTER_HOUR = 15 * 60;
const HOUR = 60 * 60;
const FAILURES = 5;
const CODES_PER_HOUR = 5;

let testApp: TestApp;
let owner: SignedInCompany;

beforeAll(async () => {
  testApp = await createTestApp();
});
afterAll(async () => {
  await testApp.close();
});
beforeEach(async () => {
  owner = await signUpCompany(testApp);
});

const post = (path: string, body: object, token?: string) => {
  const call = testApp.http.post(`/api${path}`).set('X-Forwarded-For', uniqueClientIp());
  return (token ? call.set('Authorization', `Bearer ${token}`) : call).send(body);
};
const signIn = (email: string, password: string) =>
  post('/auth/sign-in', { email, password, remember: false });
const askCode = (action: StepUpAction, currentPassword = TEST_PASSWORD) =>
  post('/auth/step-up', { action, currentPassword }, owner.session.accessToken);

function expectWait(response: { body: unknown; headers: Record<string, string> }, most: number) {
  const { retryAfterSeconds = 0 } = response.body as ApiError;
  expect(retryAfterSeconds).toBeGreaterThan(0);
  expect(retryAfterSeconds).toBeLessThanOrEqual(most);
  expect(response.headers['retry-after']).toBe(String(retryAfterSeconds));
}

describe('BUG-B2 step-up limits', () => {
  it('BUG-B2 never counts right passwords: codes run out first, after five in an hour', async () => {
    for (let sent = 0; sent < CODES_PER_HOUR; sent += 1) {
      await testApp.skipResendWait(owner.email);
      await askCode('sign_out_others').expect(202);
    }
    await testApp.skipResendWait(owner.email);
    const blocked = await askCode('sign_out_others').expect(429);
    expectWait(blocked, HOUR);
    // The code limit is not the password limit: a wrong password is still answered as one.
    await askCode('sign_out_others', 'a-wrong-guess').expect(422);
  });

  it('BUG-B2 blocks one action after five wrong passwords and says for how long', async () => {
    for (let failed = 0; failed < FAILURES; failed += 1)
      await askCode('change_password', 'a-wrong-guess').expect(422);
    expectWait(await askCode('change_password').expect(429), QUARTER_HOUR);
    await askCode('sign_out_others').expect(202);
  });

  it('BUG-B2 counts wrong codes together with wrong passwords, and success clears both', async () => {
    const wrongPassword = () => askCode('sign_out_others', 'a-wrong-guess');
    for (let failed = 0; failed < FAILURES - 1; failed += 1) await wrongPassword().expect(422);
    const before = codesSentTo(testApp, owner.email).length;
    const { challengeId } = (await askCode('sign_out_others').expect(202)).body as OtpChallenge;
    const code = await codeFor(testApp, owner.email, before + 1);
    const useCode = (value: string) =>
      post('/auth/sessions/sign-out-others', { stepUp: { challengeId, code: value } })
        .set('Authorization', `Bearer ${owner.session.accessToken}`)
        .set('Cookie', [`${AUTH_COOKIE_NAMES.refreshToken}=${owner.refreshToken}`]);
    expect((await useCode(code === '000000' ? '111111' : '000000')).status).toBe(422);
    expectWait(await useCode(code).expect(429), QUARTER_HOUR);
  });

  it('BUG-B2 does not let guesses sent at the same moment past the limit', async () => {
    const answers = await Promise.all(
      Array.from({ length: 2 * FAILURES }, () => askCode('change_email', 'a-wrong-guess')),
    );
    expect(answers.filter(({ status }) => status === 422)).toHaveLength(FAILURES);
    expect(answers.filter(({ status }) => status === 429)).toHaveLength(FAILURES);
  });
});

describe('BUG-B2 every 429 carries retryAfterSeconds', () => {
  it('BUG-B2 login lockout, for known and unknown addresses alike', async () => {
    for (const email of [owner.email, uniqueEmail('ghost')]) {
      for (let failed = 0; failed < FAILURES; failed += 1)
        await signIn(email, 'wrong-password').expect(401);
      const locked = await signIn(email, TEST_PASSWORD).expect(429);
      expect(locked.body).toMatchObject({ code: 'ACCOUNT_LOCKED' });
      expectWait(locked, QUARTER_HOUR);
    }
  });

  it('BUG-B2 a second code within the minute', async () => {
    const started = await post('/auth/sign-up', signUpInput()).expect(202);
    const { challengeId } = started.body as OtpChallenge;
    expectWait(await post('/auth/resend-code', { challengeId }).expect(429), 60);
  });
});

describe('F-20 deactivated accounts', () => {
  beforeEach(async () => {
    await testApp.prisma.user.update({
      where: { email: owner.email },
      data: { status: 'inactive' },
    });
  });

  it('F-20 the right password learns that the account is deactivated, without a session', async () => {
    const response = await signIn(owner.email, TEST_PASSWORD).expect(403);
    expect(response.body).toMatchObject({ code: 'ACCOUNT_DEACTIVATED' });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('F-20 a wrong password gets the same answer as an unknown address', async () => {
    const wrong = await signIn(owner.email, 'wrong-password').expect(401);
    const unknown = await signIn(uniqueEmail('ghost'), 'wrong-password').expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });
});

describe('the code mail question (observation: asked twice per screen)', () => {
  it('waits for the queue, so one question is enough, and asking again changes nothing', async () => {
    const email = uniqueEmail('once');
    const started = await post('/auth/sign-up', signUpInput({ email })).expect(202);
    const { challengeId } = started.body as OtpChallenge;
    const ask = async () =>
      ((await post('/auth/code-mail', { challengeId }).expect(200)).body as OtpMailState).mail;
    expect(await Promise.all([ask(), ask()])).toEqual(['sent', 'sent']);
    expect(await ask()).toBe('sent');
    expect(codesSentTo(testApp, email)).toHaveLength(1);
  });
});
