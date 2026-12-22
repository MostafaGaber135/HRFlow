// Two-step sign-up: nothing exists before the code comes back, the answers never reveal whether an address is
// taken, and codes expire, lock after five tries, work once and cannot be asked for again at once.
import {
  OTP_MAX_ATTEMPTS,
  type OtpChallenge,
  type Session,
  type SignInResult,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OtpService } from '../src/otp/otp.service.js';
import {
  codeFor,
  codesSentTo,
  createTestApp,
  mailTo,
  signUpCompany,
  signUpInput,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});
afterAll(async () => {
  await testApp.close();
});

const post = (path: string, body: object, ip = uniqueClientIp()) =>
  testApp.http.post(`/api/auth/${path}`).set('X-Forwarded-For', ip).send(body);
const verify = (challengeId: string, code: string) => post('verify-email', { challengeId, code });
const resend = (challengeId: string) => post('resend-code', { challengeId });
const wrongFor = (code: string) => (code === '000000' ? '111111' : '000000');

async function start(overrides: Parameters<typeof signUpInput>[0] = {}) {
  const input = signUpInput(overrides);
  const response = await post('sign-up', input).expect(202);
  return { input, response, challengeId: (response.body as OtpChallenge).challengeId };
}
async function finish(challengeId: string, code: string): Promise<Session> {
  const session = (await verify(challengeId, code).expect(200)).body as Session;
  testApp.trackCompany(session.user.company.id);
  return session;
}

describe('sign-up with a code', () => {
  it('creates the account only when the code comes back, then welcomes the person', async () => {
    const { input, response, challengeId } = await start({ locale: 'ar', fullName: 'منى سعيد' });
    expect(response.headers['set-cookie']).toBeUndefined();
    const code = await codeFor(testApp, input.email);
    expect(await testApp.prisma.user.findUnique({ where: { email: input.email } })).toBeNull();
    const session = await finish(challengeId, code);
    expect(session.user.locale).toBe('ar');
    const welcome = await mailTo(testApp, input.email, /أهلًا|مرحب/);
    expect(welcome.html).toContain('dir="rtl"');
    const company = await testApp.prisma.company.findUniqueOrThrow({
      where: { id: session.user.company.id },
    });
    expect(company.defaultLocale).toBe('ar');
    const left = await testApp.prisma.pendingRegistration.count({ where: { email: input.email } });
    expect(left).toBe(0);
  });

  it('answers alike for a taken address, whose owner gets a note instead of a code', async () => {
    const { email } = await signUpCompany(testApp);
    await testApp.skipResendWait(email);
    const free = await start();
    const taken = await start({ email });
    expect(Object.keys(taken.response.body as object)).toEqual(
      Object.keys(free.response.body as object),
    );
    await mailTo(testApp, email, /already/i);
    expect(codesSentTo(testApp, email)).toHaveLength(1);
    const refused = await verify(taken.challengeId, '123456').expect(422);
    expect(refused.body).toMatchObject({ code: 'OTP_INVALID' });
  });

  it('keeps two people signing up with one address apart', async () => {
    const mine = await start({ companyName: 'Mine' });
    const code = await codeFor(testApp, mine.input.email);
    await testApp.skipResendWait(mine.input.email);
    const other = await start({ email: mine.input.email, companyName: 'Other' });
    await codeFor(testApp, mine.input.email, 2);
    await verify(other.challengeId, code).expect(422);
    expect((await finish(mine.challengeId, code)).user.company.name.en).toBe('Mine');
  });

  it('stores no readable code or password', async () => {
    const { input, challengeId } = await start();
    const code = await codeFor(testApp, input.email);
    const rows = [
      await testApp.prisma.otpChallenge.findUnique({ where: { id: challengeId } }),
      await testApp.prisma.pendingRegistration.findFirst({ where: { email: input.email } }),
    ];
    expect(JSON.stringify(rows)).not.toContain(code);
    expect(JSON.stringify(rows)).not.toContain(TEST_PASSWORD);
    expect(rows[0]).toMatchObject({ codeHash: expect.stringMatching(/^[0-9a-f]{64}$/) as string });
  });

  it('forgets an unconfirmed registration after a day', async () => {
    const { input, challengeId } = await start();
    const code = await codeFor(testApp, input.email);
    const past = { expiresAt: new Date(Date.now() - 1) };
    await testApp.prisma.pendingRegistration.updateMany({
      where: { email: input.email },
      data: past,
    });
    await verify(challengeId, code).expect(410);
    await testApp.app.get(OtpService).purgeExpired();
    expect(await testApp.prisma.pendingRegistration.count({ where: { email: input.email } })).toBe(
      0,
    );
  });
});

describe('one-time codes', () => {
  it('work once', async () => {
    const { input, challengeId } = await start();
    const code = await codeFor(testApp, input.email);
    await finish(challengeId, code);
    const again = await verify(challengeId, code).expect(410);
    expect(again.body).toMatchObject({ code: 'OTP_EXPIRED' });
  });

  it('let only one of two simultaneous uses through', async () => {
    const { input, challengeId } = await start();
    const code = await codeFor(testApp, input.email);
    const answers = await Promise.all([verify(challengeId, code), verify(challengeId, code)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 410]);
    const session = answers.find(({ status }) => status === 200)?.body as Session;
    testApp.trackCompany(session.user.company.id);
  });

  it('expire after ten minutes', async () => {
    const { input, challengeId } = await start();
    const code = await codeFor(testApp, input.email);
    const row = await testApp.prisma.otpChallenge.findUniqueOrThrow({ where: { id: challengeId } });
    const minutes = (row.expiresAt.getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThanOrEqual(10);
    await testApp.prisma.otpChallenge.update({
      where: { id: challengeId },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    const late = await verify(challengeId, code).expect(410);
    expect(late.body).toMatchObject({ code: 'OTP_EXPIRED' });
  });

  it('lock after five wrong tries, even for the right code, until a new one is sent', async () => {
    const { input, challengeId } = await start();
    const code = await codeFor(testApp, input.email);
    for (let attempt = 1; attempt < OTP_MAX_ATTEMPTS; attempt += 1)
      await verify(challengeId, wrongFor(code)).expect(422);
    const last = await verify(challengeId, wrongFor(code)).expect(410);
    expect(last.body).toMatchObject({ code: 'OTP_LOCKED' });
    await verify(challengeId, code).expect(410);
    await testApp.skipResendWait(input.email);
    await resend(challengeId).expect(200);
    await finish(challengeId, await codeFor(testApp, input.email, 2));
  });

  it('can be asked for again after a minute, which replaces the old code', async () => {
    const { input, challengeId } = await start();
    const first = await codeFor(testApp, input.email);
    const early = await resend(challengeId).expect(429);
    expect(Number(early.headers['retry-after'])).toBeGreaterThan(0);
    await testApp.skipResendWait(input.email);
    await resend(challengeId).expect(200);
    const second = await codeFor(testApp, input.email, 2);
    if (first !== second) await verify(challengeId, first).expect(422);
    await finish(challengeId, second);
  });

  it('are limited to five an hour per address and thirty per network', async () => {
    const { input, challengeId } = await start();
    for (let count = 2; count <= 5; count += 1) {
      await testApp.skipResendWait(input.email);
      await resend(challengeId).expect(200);
    }
    await testApp.skipResendWait(input.email);
    await resend(challengeId).expect(429);
    const ip = uniqueClientIp();
    const ask = () => post('password/forgot', { email: uniqueEmail('flood') }, ip);
    for (let count = 0; count < 30; count += 1) await ask().expect(202);
    await ask().expect(429);
  });

  it('only open what they were made for', async () => {
    const { email } = await signUpCompany(testApp);
    const response = await post('password/forgot', { email }).expect(202);
    const code = await codeFor(testApp, email, 2);
    await verify((response.body as OtpChallenge).challengeId, code).expect(422);
  });
});

describe('signing in before the address is confirmed', () => {
  const signIn = (email: string, password: string) =>
    post('sign-in', { email, password, remember: false, locale: 'ar' });

  it('does not tell whether an address has an account after signing up with it', async () => {
    const { email } = await signUpCompany(testApp);
    const password = 'The-password-of-a-str4nger';
    const answers = [];
    for (const address of [email, uniqueEmail('stranger')]) {
      await testApp.skipResendWait(address);
      await start({ email: address, password });
      await testApp.skipResendWait(address);
      const answer = await post('sign-in', { email: address, password, remember: false });
      answers.push([answer.status, Object.keys(answer.body as object)]);
    }
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0]?.[0]).toBe(200);
    expect(codesSentTo(testApp, email)).toHaveLength(1);
  });

  it('continues the sign-up, but only with the right password', async () => {
    const { input } = await start();
    await codeFor(testApp, input.email);
    await testApp.skipResendWait(input.email);
    await signIn(input.email, 'wrong-password').expect(401);
    const result = (await signIn(input.email, TEST_PASSWORD).expect(200)).body as SignInResult;
    if (!('verification' in result)) throw new Error('Expected a verification step');
    await finish(result.verification.challengeId, await codeFor(testApp, input.email, 2));
  });

  it('asks an unverified user for a code, in the language they saved', async () => {
    const { email, session } = await signUpCompany(testApp);
    await testApp.prisma.user.update({
      where: { id: session.user.id },
      data: { emailVerifiedAt: null },
    });
    const response = await signIn(email, TEST_PASSWORD).expect(200);
    expect(response.headers['set-cookie']).toBeUndefined();
    const result = response.body as SignInResult;
    if (!('verification' in result)) throw new Error('Expected a verification step');
    // They saved English; the page they sign in from is Arabic.
    const mail = await mailTo(testApp, email, /code/i);
    expect(mail.html).toContain('dir="ltr"');
    await finish(result.verification.challengeId, await codeFor(testApp, email, 2));
    await signIn(email, TEST_PASSWORD).expect(200);
  });
});
