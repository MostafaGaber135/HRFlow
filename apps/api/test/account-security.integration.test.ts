// Phase 9c threat: somebody who knows or guesses the password signs in and tries to lock the real owner out.
// Sensitive changes need a fresh code from the owner's mailbox; new browsers are reported by e-mail with a single-use
// "This wasn't me" link; a password reset ends every session and every open code; nobody reaches another's sessions.
import {
  AUTH_COOKIE_NAMES,
  type ActiveSessionList,
  type OtpChallenge,
  type Session,
  type StepUpAction,
} from '@hrflow/shared';
import type request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  codeFor,
  codesSentTo,
  cookiesOf,
  createTestApp,
  mailTo,
  signUpCompany,
  TEST_PASSWORD,
  uniqueClientIp,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

const NEW_PASSWORD = 'A-brand-new-passw0rd';
const { refreshToken: REFRESH, csrfToken: CSRF, device: DEVICE } = AUTH_COOKIE_NAMES;
const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});
afterAll(async () => {
  await testApp.close();
});

/** One browser: its own cookies (refresh, CSRF, device) and the access token of its session. */
interface Browser {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  deviceToken: string | undefined;
}

function browserOf(response: request.Response, deviceToken?: string): Browser {
  const cookies = cookiesOf(response);
  return {
    accessToken: (response.body as Session).accessToken,
    refreshToken: cookies.get(REFRESH)?.value ?? '',
    csrfToken: cookies.get(CSRF)?.value ?? '',
    deviceToken: cookies.get(DEVICE)?.value ?? deviceToken,
  };
}

function signIn(
  email: string,
  password = TEST_PASSWORD,
  userAgent = CHROME_WINDOWS,
  device?: string,
) {
  const call = testApp.http
    .post('/api/auth/sign-in')
    .set('X-Forwarded-For', uniqueClientIp())
    .set('User-Agent', userAgent)
    .send({ email, password, remember: true });
  return device ? call.set('Cookie', [`${DEVICE}=${device}`]) : call;
}

async function signedIn(email: string, userAgent = CHROME_WINDOWS): Promise<Browser> {
  return browserOf(await signIn(email, TEST_PASSWORD, userAgent).expect(200));
}

/** A call from a browser: access token, cookies and CSRF header as the web app sends them. */
function from(browser: Browser, method: 'get' | 'post', path: string, body?: object) {
  const call = testApp.http[method](`/api${path}`)
    .set('Authorization', `Bearer ${browser.accessToken}`)
    .set('X-Forwarded-For', uniqueClientIp())
    .set('Cookie', [`${REFRESH}=${browser.refreshToken}`, `${CSRF}=${browser.csrfToken}`])
    .set('x-csrf-token', browser.csrfToken);
  return body ? call.send(body) : call;
}

const askCode = (browser: Browser, action: StepUpAction, currentPassword = TEST_PASSWORD) =>
  from(browser, 'post', '/auth/step-up', { action, currentPassword });

/** Asks for a step-up code and reads it from the owner's mailbox, as the owner would. */
async function stepUp(browser: Browser, email: string, action: StepUpAction) {
  await testApp.skipResendWait(email);
  const before = codesSentTo(testApp, email).length;
  const { challengeId } = (await askCode(browser, action).expect(202)).body as OtpChallenge;
  return { challengeId, code: await codeFor(testApp, email, before + 1) };
}

const sessionsOf = async (browser: Browser) =>
  ((await from(browser, 'get', '/auth/sessions').expect(200)).body as ActiveSessionList).items;

const stillIn = (browser: Browser) =>
  testApp.http.get('/api/auth/me').set('Authorization', `Bearer ${browser.accessToken}`);

/** The token of the latest "This wasn't me" link mailed to an address. */
async function notMeToken(email: string): Promise<string> {
  const mail = await mailTo(testApp, email, /\/not-me#/);
  return /\/not-me#([A-Za-z0-9_-]+)/.exec(mail.text)?.[1] ?? '';
}
const notMe = (token: string) =>
  testApp.http.post('/api/auth/not-me').set('X-Forwarded-For', uniqueClientIp()).send({ token });

let company: SignedInCompany;
let owner: Browser;

beforeEach(async () => {
  company = await signUpCompany(testApp);
  owner = {
    accessToken: company.session.accessToken,
    refreshToken: company.refreshToken,
    csrfToken: company.csrfToken,
    deviceToken: undefined,
  };
});

describe('an attacker with the password but not the mailbox', () => {
  it('cannot sign the owner out, one device or all of them', async () => {
    const attacker = await signedIn(company.email);
    const ownerSession = (await sessionsOf(attacker)).find((session) => !session.current);
    // Asking works (the code goes to the owner), but the attacker never sees the code.
    const { challengeId } = (await askCode(attacker, 'sign_out_others').expect(202))
      .body as OtpChallenge;
    await from(attacker, 'post', '/auth/sessions/sign-out-others', {}).expect(400);
    for (const code of ['000000', '123456', '999999'])
      await from(attacker, 'post', '/auth/sessions/sign-out-others', {
        stepUp: { challengeId, code },
      }).expect(422);
    await from(attacker, 'post', `/auth/sessions/${ownerSession?.id ?? ''}/sign-out`, {
      stepUp: { challengeId, code: '111111' },
    }).expect(422);
    await stillIn(owner).expect(200);
    expect(await sessionsOf(owner)).toHaveLength(2);
    // The owner is told a code was asked for, in words that say what to do.
    const mail = await mailTo(testApp, company.email, /sign out of your other devices/);
    expect(mail.text).toMatch(/change your password/);
  });

  it('cannot change the password or the address with the password alone', async () => {
    const attacker = await signedIn(company.email);
    const proof = { challengeId: crypto.randomUUID(), code: '123456' };
    await from(attacker, 'post', '/auth/password/change', {
      currentPassword: TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
    }).expect(400);
    await from(attacker, 'post', '/auth/password/change', {
      currentPassword: TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
      stepUp: proof,
    }).expect(410);
    await from(attacker, 'post', '/me/email', {
      email: 'attacker@integration.test',
      currentPassword: TEST_PASSWORD,
      stepUp: proof,
    }).expect(410);
    await signIn(company.email).expect(200);
  });

  it('gets the code mailed only after the right password, and is slowed down', async () => {
    const attacker = await signedIn(company.email);
    const before = codesSentTo(testApp, company.email).length;
    const wrong = await askCode(attacker, 'sign_out_others', 'a-wrong-guess').expect(422);
    expect(wrong.body).toMatchObject({ code: 'WRONG_PASSWORD' });
    expect(codesSentTo(testApp, company.email)).toHaveLength(before);
    const audit = await testApp.prisma.auditLog.findMany({
      where: { actorId: company.session.user.id, action: { startsWith: 'account.step_up' } },
    });
    expect(audit).toEqual([]);
  });

  it('waits a minute before resending the same change, but not before a different one', async () => {
    const owner = await signedIn(company.email);
    await testApp.skipResendWait(company.email);
    await askCode(owner, 'change_password').expect(202);
    await askCode(owner, 'change_email').expect(202);
    await askCode(owner, 'change_password').expect(429);
    await testApp.skipResendWait(company.email);
  });
});

describe('step-up codes', () => {
  it('work once, for the change they were asked for, by the person who asked', async () => {
    const other = await signedIn(company.email);
    const forDevice = await stepUp(owner, company.email, 'sign_out_device');
    // A code asked for one device cannot sign out all of them.
    await from(owner, 'post', '/auth/sessions/sign-out-others', { stepUp: forDevice }).expect(422);
    const proof = await stepUp(owner, company.email, 'sign_out_others');
    const stranger = await signUpCompany(testApp);
    const strangerBrowser = {
      accessToken: stranger.session.accessToken,
      refreshToken: stranger.refreshToken,
      csrfToken: stranger.csrfToken,
      deviceToken: undefined,
    };
    await from(strangerBrowser, 'post', '/auth/sessions/sign-out-others', { stepUp: proof }).expect(
      422,
    );
    // The stranger's try spent the code; the owner asks again and it works, once.
    const fresh = await stepUp(owner, company.email, 'sign_out_others');
    const kept = await from(owner, 'post', '/auth/sessions/sign-out-others', {
      stepUp: fresh,
    }).expect(200);
    const keptBrowser = browserOf(kept);
    await stillIn(keptBrowser).expect(200);
    await from(keptBrowser, 'post', '/auth/sessions/sign-out-others', { stepUp: fresh }).expect(
      410,
    );
    await stillIn(other).expect(401);
    await mailTo(testApp, company.email, /other devices were signed out/i);
    const log = await testApp.prisma.auditLog.findMany({
      where: { actorId: company.session.user.id, action: 'account.step_up_mismatch' },
    });
    expect(log).toHaveLength(1);
    // No code ever reaches the audit log.
    expect(JSON.stringify(log)).not.toContain(fresh.code);
  });

  it('change the password and keep this device signed in', async () => {
    const other = await signedIn(company.email);
    const proof = await stepUp(owner, company.email, 'change_password');
    const changed = await from(owner, 'post', '/auth/password/change', {
      currentPassword: TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
      stepUp: proof,
    }).expect(200);
    await stillIn(browserOf(changed)).expect(200);
    await stillIn(other).expect(401);
    await signIn(company.email, NEW_PASSWORD).expect(200);
  });

  it('change the address only with a code from the old mailbox, then one from the new', async () => {
    const proof = await stepUp(owner, company.email, 'change_email');
    const email = `moved.${crypto.randomUUID()}@integration.test`;
    const { challengeId } = (
      await from(owner, 'post', '/me/email', {
        email,
        currentPassword: TEST_PASSWORD,
        stepUp: proof,
      }).expect(202)
    ).body as OtpChallenge;
    const code = await codeFor(testApp, email);
    await from(owner, 'post', '/me/email/verify', { challengeId, code }).expect(204);
    await signIn(email).expect(200);
  });
});

describe('signing out one device', () => {
  it('ends that device at once, leaves the others and tells the owner', async () => {
    const phone = await signedIn(company.email, SAFARI_IPHONE);
    const laptop = await signedIn(company.email, CHROME_WINDOWS);
    const sessions = await sessionsOf(owner);
    const target = sessions.find((session) => session.device.system === 'iPhone');
    expect(target?.device).toEqual({ browser: 'Safari', system: 'iPhone', phone: true });
    expect(target?.startedAt).toBeDefined();
    const proof = await stepUp(owner, company.email, 'sign_out_device');
    await from(owner, 'post', `/auth/sessions/${target?.id ?? ''}/sign-out`, {
      stepUp: proof,
    }).expect(204);
    // Its access token stops working now, not when it runs out.
    await stillIn(phone).expect(401);
    await stillIn(laptop).expect(200);
    await stillIn(owner).expect(200);
    const refresh = testApp.http
      .post('/api/auth/refresh')
      .set('Cookie', [`${REFRESH}=${phone.refreshToken}`, `${CSRF}=${phone.csrfToken}`])
      .set('x-csrf-token', phone.csrfToken);
    await refresh.expect(401);
    await mailTo(testApp, company.email, /Safari on iPhone/);
  });

  it('never reaches this device or anybody else’s sessions', async () => {
    const current = (await sessionsOf(owner)).find((session) => session.current);
    const proof = await stepUp(owner, company.email, 'sign_out_device');
    await from(owner, 'post', `/auth/sessions/${current?.id ?? ''}/sign-out`, {
      stepUp: proof,
    }).expect(404);
    const stranger = await signUpCompany(testApp);
    const theirs = await testApp.prisma.refreshToken.findFirstOrThrow({
      where: { userId: stranger.session.user.id },
    });
    const again = await stepUp(owner, company.email, 'sign_out_device');
    await from(owner, 'post', `/auth/sessions/${theirs.familyId}/sign-out`, {
      stepUp: again,
    }).expect(404);
    const live = await testApp.prisma.refreshToken.count({
      where: { familyId: theirs.familyId, revokedAt: null },
    });
    expect(live).toBe(1);
    await from(owner, 'post', '/auth/sessions/not-an-id/sign-out', { stepUp: again }).expect(400);
  });
});

describe('new sign-ins', () => {
  it('BUG-B3 are mailed for every new session, from a known browser too', async () => {
    const first = await signIn(company.email, TEST_PASSWORD, CHROME_WINDOWS).expect(200);
    const mail = await mailTo(testApp, company.email, /New sign-in/);
    expect(mail.text).toContain('Chrome on Windows');
    expect(mail.text).toMatch(/\(Africa\/Cairo\)/);
    const device = cookiesOf(first).get(DEVICE);
    expect(device?.attributes).toMatch(/HttpOnly/i);
    expect(device?.attributes).toMatch(/Path=\/api\/auth/);
    await signIn(company.email, TEST_PASSWORD, CHROME_WINDOWS, device?.value).expect(200);
    const alerts = () =>
      testApp.outbox.filter(
        ({ to, subject }) => to === company.email && /New sign-in/.test(subject),
      );
    // One each; the session that came with creating the company has the welcome message instead.
    await vi.waitFor(() => {
      expect(alerts()).toHaveLength(2);
    }, 5_000);
    // No IP address is kept for devices.
    const rows = await testApp.prisma.knownDevice.findMany({
      where: { userId: company.session.user.id },
    });
    expect(JSON.stringify(rows)).not.toMatch(/198\.18\./);
  });

  it('"This wasn\'t me" works once: everyone is out, and only a reset by code lets anyone back in', async () => {
    const attacker = await signedIn(company.email);
    const token = await notMeToken(company.email);
    const pending = await askCode(owner, 'sign_out_others').expect(202);
    await notMe(token).expect(204);
    await notMe(token).expect(410);
    await stillIn(attacker).expect(401);
    await stillIn(owner).expect(401);
    const locked = await signIn(company.email).expect(403);
    expect(locked.body).toMatchObject({ code: 'PASSWORD_RESET_REQUIRED' });
    // A code asked for before the lock no longer works.
    const { challengeId } = pending.body as OtpChallenge;
    const late = codesSentTo(testApp, company.email).at(-1) ?? '';
    await from(attacker, 'post', '/auth/sessions/sign-out-others', {
      stepUp: { challengeId, code: late },
    }).expect(401);
    const stored = await testApp.prisma.otpChallenge.findUniqueOrThrow({
      where: { id: challengeId },
    });
    expect(stored.consumedAt).not.toBeNull();
    await resetPassword(company.email);
    await signIn(company.email, NEW_PASSWORD).expect(200);
  });

  it('refuses made-up and malformed links alike', async () => {
    await notMe('x'.repeat(43)).expect(410);
    await notMe('../../etc/passwd').expect(400);
  });
});

async function resetPassword(email: string): Promise<void> {
  await testApp.skipResendWait(email);
  const before = codesSentTo(testApp, email).length;
  const post = (path: string, body: object) =>
    testApp.http.post(`/api${path}`).set('X-Forwarded-For', uniqueClientIp()).send(body);
  const { challengeId } = (await post('/auth/password/forgot', { email }).expect(202))
    .body as OtpChallenge;
  const code = await codeFor(testApp, email, before + 1);
  const { token } = (await post('/auth/password/verify', { challengeId, code }).expect(200))
    .body as { token: string };
  await post('/auth/password/reset', { token, password: NEW_PASSWORD }).expect(204);
}

describe('a password reset', () => {
  it('ends every session and refresh token, and spends every open code', async () => {
    const other = await signedIn(company.email);
    const { challengeId, code } = await stepUp(owner, company.email, 'change_password');
    await resetPassword(company.email);
    await stillIn(owner).expect(401);
    await stillIn(other).expect(401);
    const live = await testApp.prisma.refreshToken.count({
      where: { userId: company.session.user.id, revokedAt: null },
    });
    expect(live).toBe(0);
    const fresh = browserOf(await signIn(company.email, NEW_PASSWORD).expect(200));
    await from(fresh, 'post', '/auth/password/change', {
      currentPassword: NEW_PASSWORD,
      newPassword: TEST_PASSWORD,
      stepUp: { challengeId, code },
    }).expect(410);
  });
});
