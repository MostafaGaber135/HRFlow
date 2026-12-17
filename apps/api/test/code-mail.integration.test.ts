// The code screen learns whether the e-mail with the code went out: sent, or failed so the person can ask again.
// Unknown addresses read as sent, so the answer never tells whether an account exists.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { OtpChallenge, OtpMailState } from '@hrflow/shared';
import { AUTH_RATE_RULES } from '../src/auth/auth-throttle.js';
import {
  createTestApp,
  signUpInput,
  uniqueClientIp,
  uniqueEmail,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
const WAIT = { timeout: 5_000, interval: 50 };

beforeAll(async () => {
  testApp = await createTestApp();
});
afterAll(async () => {
  await testApp.close();
});

const post = (path: string, body: object) =>
  testApp.http.post(path).set('X-Forwarded-For', uniqueClientIp()).send(body);

async function mailOf(challengeId: string): Promise<OtpMailState['mail']> {
  const response = await post('/api/auth/code-mail', { challengeId }).expect(200);
  return (response.body as OtpMailState).mail;
}

async function signUp(email: string): Promise<string> {
  const response = await post('/api/auth/sign-up', signUpInput({ email })).expect(202);
  return (response.body as OtpChallenge).challengeId;
}

describe('the code mail state', () => {
  it('says sent once the mail went out', async () => {
    const challengeId = await signUp(uniqueEmail('sent'));
    await vi.waitFor(async () => {
      expect(await mailOf(challengeId)).toBe('sent');
    }, WAIT);
  });

  it('says failed when the mail server refused it, and a new code starts again', async () => {
    const email = uniqueEmail('refused');
    testApp.failingAddresses.add(email);
    const challengeId = await signUp(email);
    await vi.waitFor(async () => {
      expect(await mailOf(challengeId)).toBe('failed');
    }, WAIT);
    testApp.failingAddresses.delete(email);
    await testApp.skipResendWait(email);
    await post('/api/auth/resend-code', { challengeId }).expect(200);
    await vi.waitFor(async () => {
      expect(await mailOf(challengeId)).toBe('sent');
    }, WAIT);
  });

  it('reads as sent for an address without an account', async () => {
    const response = await post('/api/auth/password/forgot', { email: uniqueEmail('nobody') });
    const { challengeId } = response.body as OtpChallenge;
    await vi.waitFor(async () => {
      expect(await mailOf(challengeId)).toBe('sent');
    }, WAIT);
  });

  it('limits how often one address may ask', async () => {
    const challengeId = await signUp(uniqueEmail('often'));
    const ip = uniqueClientIp();
    const ask = () =>
      testApp.http.post('/api/auth/code-mail').set('X-Forwarded-For', ip).send({ challengeId });
    for (let attempt = 0; attempt < AUTH_RATE_RULES.codeMailChecksPerIp.limit; attempt += 1)
      await ask().expect(200);
    const blocked = await ask().expect(429);
    expect(blocked.body).toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('refuses ids it does not know', async () => {
    const response = await post('/api/auth/code-mail', { challengeId: crypto.randomUUID() });
    expect(response.status).toBe(410);
    await post('/api/auth/code-mail', { challengeId: 'not-an-id' }).expect(400);
  });
});
