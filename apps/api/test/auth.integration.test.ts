// Integration tests for /api/auth against real Postgres and Redis: sign-up, sign-in, lockout, refresh
// rotation with reuse detection, sign-out, CSRF and the error shape. Each case maps to a security checklist item.
import { AUTH_COOKIE_NAMES, CSRF_HEADER_NAME, PERMISSION_KEYS, type Session } from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPEAT_GRACE_SECONDS } from '../src/auth/refresh-token.service.js';
import {
  cookiesOf,
  createTestApp,
  signUpCompany,
  signUpInput,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  withRefreshCookies,
  type TestApp,
} from './support/test-app.js';

const FAILURES_BEFORE_LOCK = 5;
const SIGN_IN_FAILURES_PER_IP = 50;
const SIGN_UPS_PER_IP = 5;

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

function signIn(email: string, password: string, remember = false) {
  return testApp.http
    .post('/api/auth/sign-in')
    .set('X-Forwarded-For', uniqueClientIp())
    .send({ email, password, remember });
}

describe('company sign-up', () => {
  it('creates the company with its first user as Company Admin holding every permission', async () => {
    const { session } = await signUpCompany(testApp, {
      companyName: 'Delta Logistics',
      fullName: 'Mona Ibrahim',
    });
    expect(session.user.role.key).toBe('admin');
    expect([...session.user.permissions].sort()).toEqual([...PERMISSION_KEYS].sort());
    expect(session.user.company.name.en).toBe('Delta Logistics');
    const roles = await testApp.prisma.role.findMany({
      where: { companyId: session.user.company.id },
    });
    expect(roles.map((role) => role.key).sort()).toEqual(['admin', 'employee', 'manager']);
  });

  it('sets the refresh cookie httpOnly, Secure, SameSite=Strict and limited to /api/auth', async () => {
    const response = await testApp.http
      .post('/api/auth/sign-up')
      .set('X-Forwarded-For', uniqueClientIp())
      .send(signUpInput())
      .expect(201);
    testApp.trackCompany((response.body as Session).user.company.id);
    const refresh = cookiesOf(response).get(AUTH_COOKIE_NAMES.refreshToken);
    expect(refresh?.attributes).toMatch(/HttpOnly/i);
    expect(refresh?.attributes).toMatch(/Secure/i);
    expect(refresh?.attributes).toMatch(/SameSite=Strict/i);
    expect(refresh?.attributes).toMatch(/Path=\/api\/auth/i);
    expect(cookiesOf(response).get(AUTH_COOKIE_NAMES.csrfToken)?.attributes).not.toMatch(
      /HttpOnly/i,
    );
  });

  it('never returns or stores the password in a readable form', async () => {
    const { session, email } = await signUpCompany(testApp);
    expect(JSON.stringify(session)).not.toMatch(/argon2|passwordHash|integration-test-password/);
    const stored = await testApp.prisma.user.findUniqueOrThrow({ where: { email } });
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('ignores a companyId sent by the client', async () => {
    const victim = await signUpCompany(testApp);
    const response = await testApp.http
      .post('/api/auth/sign-up')
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ ...signUpInput(), companyId: victim.session.user.company.id })
      .expect(201);
    const attacker = response.body as Session;
    testApp.trackCompany(attacker.user.company.id);
    expect(attacker.user.company.id).not.toBe(victim.session.user.company.id);
  });

  it('refuses a second account with the same email', async () => {
    const { email } = await signUpCompany(testApp);
    const response = await testApp.http
      .post('/api/auth/sign-up')
      .set('X-Forwarded-For', uniqueClientIp())
      .send(signUpInput({ email }))
      .expect(409);
    expect(response.body).toEqual({ error: expect.any(String) as string, code: 'EMAIL_TAKEN' });
  });

  it('rate-limits sign-ups per IP address', async () => {
    const clientIp = uniqueClientIp();
    for (let attempt = 0; attempt < SIGN_UPS_PER_IP; attempt += 1) {
      const response = await testApp.http
        .post('/api/auth/sign-up')
        .set('X-Forwarded-For', clientIp)
        .send(signUpInput())
        .expect(201);
      testApp.trackCompany((response.body as Session).user.company.id);
    }
    const blocked = await testApp.http
      .post('/api/auth/sign-up')
      .set('X-Forwarded-For', clientIp)
      .send(signUpInput())
      .expect(429);
    expect(blocked.body).toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('answers invalid input with field codes and never echoes the input', async () => {
    const response = await testApp.http
      .post('/api/auth/sign-up')
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ ...signUpInput(), email: '<script>alert(1)</script>', password: 'short' })
      .expect(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      fields: { email: expect.any(String) as string },
    });
    expect(JSON.stringify(response.body)).not.toContain('<script>');
  });
});

describe('sign-in', () => {
  it('signs in with the right password and remembers the session when asked', async () => {
    const { email } = await signUpCompany(testApp);
    const response = await signIn(email, TEST_PASSWORD, true).expect(200);
    expect((response.body as Session).accessToken).toEqual(expect.any(String));
    expect(cookiesOf(response).get(AUTH_COOKIE_NAMES.refreshToken)?.attributes).toMatch(
      /Expires=/i,
    );
  });

  it('keeps the refresh cookie for the browser session only without "remember me"', async () => {
    const { email } = await signUpCompany(testApp);
    const response = await signIn(email, TEST_PASSWORD, false).expect(200);
    expect(cookiesOf(response).get(AUTH_COOKIE_NAMES.refreshToken)?.attributes).not.toMatch(
      /Expires=/i,
    );
  });

  it('gives the same answer for a wrong password and an unknown email (no user enumeration)', async () => {
    const { email } = await signUpCompany(testApp);
    const wrongPassword = await signIn(email, 'not-the-password').expect(401);
    const unknownEmail = await signIn(uniqueEmail('nobody'), 'not-the-password').expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body).toEqual({
      error: 'Email or password is incorrect.',
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('locks an email after repeated failures, even for the right password, and unknown emails behave the same', async () => {
    const { email } = await signUpCompany(testApp);
    const unknown = uniqueEmail('ghost');
    for (let attempt = 0; attempt < FAILURES_BEFORE_LOCK; attempt += 1) {
      await signIn(email, 'wrong-password').expect(401);
      await signIn(unknown, 'wrong-password').expect(401);
    }
    const locked = await signIn(email, TEST_PASSWORD).expect(429);
    expect(locked.body).toMatchObject({ code: 'ACCOUNT_LOCKED' });
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await signIn(unknown, TEST_PASSWORD).expect(429)).body).toEqual(locked.body);
  });

  it('rejects a deactivated user with the generic error', async () => {
    const { email } = await signUpCompany(testApp);
    await testApp.prisma.user.update({ where: { email }, data: { status: 'inactive' } });
    expect((await signIn(email, TEST_PASSWORD).expect(401)).body).toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });

  it('stops wrong passwords from one address even when every account is different', async () => {
    const isolated = await createTestApp();
    try {
      for (let attempt = 0; attempt < SIGN_IN_FAILURES_PER_IP; attempt += 1) {
        await isolated.http
          .post('/api/auth/sign-in')
          .send({ email: uniqueEmail(`flood${String(attempt)}`), password: 'x', remember: false });
      }
      const blocked = await isolated.http
        .post('/api/auth/sign-in')
        .send({ email: uniqueEmail('flood'), password: 'x', remember: false })
        .expect(429);
      expect(blocked.body).toMatchObject({ code: 'RATE_LIMITED' });
    } finally {
      await isolated.close();
    }
  });
});

describe('refresh token rotation', () => {
  it('needs the CSRF header that matches the CSRF cookie', async () => {
    const { refreshToken, csrfToken } = await signUpCompany(testApp);
    const withoutHeader = await testApp.http
      .post('/api/auth/refresh')
      .set('Cookie', [
        `${AUTH_COOKIE_NAMES.refreshToken}=${refreshToken}`,
        `${AUTH_COOKIE_NAMES.csrfToken}=${csrfToken}`,
      ])
      .expect(403);
    expect(withoutHeader.body).toMatchObject({ code: 'CSRF_FAILED' });
    await withRefreshCookies(testApp.http.post('/api/auth/refresh'), refreshToken, csrfToken)
      .set(CSRF_HEADER_NAME, 'forged-value')
      .expect(403);
  });

  it('rejects requests from an origin outside the allowlist', async () => {
    const { refreshToken, csrfToken } = await signUpCompany(testApp);
    const response = await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    )
      .set('Origin', 'https://evil.example')
      .expect(403);
    expect(response.body).toMatchObject({ code: 'CSRF_FAILED' });
  });

  it('issues a new refresh token and a new access token on every refresh', async () => {
    const { refreshToken, csrfToken } = await signUpCompany(testApp);
    const response = await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    )
      .set('Origin', testApp.allowedOrigin)
      .expect(200);
    const rotated = cookiesOf(response).get(AUTH_COOKIE_NAMES.refreshToken)?.value;
    expect(rotated).toBeTruthy();
    expect(rotated).not.toBe(refreshToken);
    expect((response.body as Session).accessToken).toEqual(expect.any(String));
  });

  /** Moves the moment a token was used past the grace period for immediate repeats. */
  const backdateLastUse = (userId: string) =>
    testApp.prisma.refreshToken.updateMany({
      where: { userId, usedAt: { not: null } },
      data: { usedAt: new Date(Date.now() - (REPEAT_GRACE_SECONDS + 1) * 1000) },
    });

  it('forgives two tabs or a reload that send the same token at the same moment', async () => {
    const { refreshToken, csrfToken } = await signUpCompany(testApp);
    const refresh = (token: string) =>
      withRefreshCookies(testApp.http.post('/api/auth/refresh'), token, csrfToken);
    const answers = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    for (const answer of answers)
      await refresh(cookiesOf(answer).get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '').expect(200);
  });

  it('does not forgive a repeat after signing out', async () => {
    const { refreshToken, csrfToken } = await signUpCompany(testApp);
    const first = await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    ).expect(200);
    const successor = cookiesOf(first).get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '';
    await withRefreshCookies(testApp.http.post('/api/auth/sign-out'), successor, csrfToken).expect(
      204,
    );
    await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    ).expect(401);
  });

  it('detects reuse of a rotated token and revokes the whole session family', async () => {
    const { refreshToken, csrfToken, session } = await signUpCompany(testApp);
    const first = await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    ).expect(200);
    const successor = cookiesOf(first).get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '';
    await backdateLastUse(session.user.id);
    const replay = await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    ).expect(401);
    expect(replay.body).toMatchObject({ code: 'SESSION_EXPIRED' });
    await withRefreshCookies(testApp.http.post('/api/auth/refresh'), successor, csrfToken).expect(
      401,
    );
    const audit = await testApp.prisma.auditLog.findMany({
      where: { companyId: session.user.company.id, action: 'session.reuse_detected' },
    });
    expect(audit).toHaveLength(1);
  });

  it('stores only a SHA-256 digest of refresh tokens', async () => {
    const { refreshToken, session } = await signUpCompany(testApp);
    const stored = await testApp.prisma.refreshToken.findMany({
      where: { userId: session.user.id },
    });
    expect(
      stored.every((row) => row.tokenHash.length === 64 && row.tokenHash !== refreshToken),
    ).toBe(true);
  });
});

describe('sign-out', () => {
  it('revokes the session so the refresh token stops working, and clears the cookies', async () => {
    const { refreshToken, csrfToken } = await signUpCompany(testApp);
    const response = await withRefreshCookies(
      testApp.http.post('/api/auth/sign-out'),
      refreshToken,
      csrfToken,
    ).expect(204);
    expect(cookiesOf(response).get(AUTH_COOKIE_NAMES.refreshToken)?.value).toBe('');
    await withRefreshCookies(
      testApp.http.post('/api/auth/refresh'),
      refreshToken,
      csrfToken,
    ).expect(401);
  });
});

describe('access tokens', () => {
  it('protects routes by default and returns the session user with a valid token', async () => {
    const { session } = await signUpCompany(testApp);
    await testApp.http.get('/api/auth/me').expect(401);
    const me = await testApp.http
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(200);
    expect(me.body).toEqual(session.user);
  });

  it('rejects a tampered token', async () => {
    const { session } = await signUpCompany(testApp);
    const [header, payload, signature = ''] = session.accessToken.split('.');
    const tampered = `${header ?? ''}.${payload ?? ''}.${signature.slice(0, -2)}xx`;
    await testApp.http.get('/api/auth/me').set('Authorization', `Bearer ${tampered}`).expect(401);
  });

  it('stops working as soon as the user is deactivated', async () => {
    const { session, email } = await signUpCompany(testApp);
    await testApp.prisma.user.update({ where: { email }, data: { status: 'inactive' } });
    await testApp.http
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${session.accessToken}`)
      .expect(401);
  });
});

describe('HTTP hardening', () => {
  it('sends security headers and hides the framework', async () => {
    const response = await testApp.http.get('/api/health').expect(200);
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('answers CORS only for allowed origins', async () => {
    const allowed = await testApp.http
      .options('/api/auth/sign-in')
      .set('Origin', testApp.allowedOrigin)
      .set('Access-Control-Request-Method', 'POST');
    expect(allowed.headers['access-control-allow-origin']).toBe(testApp.allowedOrigin);
    const denied = await testApp.http
      .options('/api/auth/sign-in')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('uses the { error, code } shape for unknown routes, malformed JSON and oversized bodies', async () => {
    expect((await testApp.http.get('/api/does-not-exist').expect(404)).body).toEqual({
      error: 'Not found.',
      code: 'NOT_FOUND',
    });
    const malformed = await testApp.http
      .post('/api/auth/sign-in')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(malformed.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(JSON.stringify(malformed.body)).not.toMatch(/at .*\.js|SyntaxError/);
    const oversized = await testApp.http
      .post('/api/auth/sign-in')
      .send({ email: 'a@b.eg', password: 'x'.repeat(200_000), remember: false })
      .expect(413);
    expect(oversized.body).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });
});
