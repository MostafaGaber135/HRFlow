// The profile page's API: own details and preferences, password and address changes, signed-in devices, and
// profile pictures (real content only, no metadata, visible inside the company only).
import {
  AUTH_COOKIE_NAMES,
  AVATAR_MAX_BYTES,
  type ActiveSessionList,
  type AvatarIndex,
  type OtpChallenge,
  type Profile,
  type Session,
} from '@hrflow/shared';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addPerson,
  codeFor,
  codesSentTo,
  cookiesOf,
  createTestApp,
  mailTo,
  signUpCompany,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  withRefreshCookies,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

const NEW_PASSWORD = 'A-brand-new-passw0rd';
const REFRESH = AUTH_COOKIE_NAMES.refreshToken;

let testApp: TestApp;
let company: SignedInCompany;

beforeAll(async () => {
  testApp = await createTestApp();
});
beforeEach(async () => {
  company = await signUpCompany(testApp);
});
afterAll(async () => {
  rmSync(resolve(testApp.environment.UPLOAD_DIR), { recursive: true, force: true });
  await testApp.close();
});

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const own = () => bearer(company.session.accessToken);
const get = (path: string, headers = own()) => testApp.http.get(`/api${path}`).set(headers);
const post = (path: string, body: object, headers = own()) =>
  testApp.http.post(`/api${path}`).set(headers).set('X-Forwarded-For', uniqueClientIp()).send(body);
const withCookie = (test: ReturnType<typeof get>, token = company.refreshToken) =>
  withRefreshCookies(test, token, company.csrfToken);
/** A code from the owner's mailbox for one change, as the profile page asks for it. */
async function stepUp(action: string) {
  await testApp.skipResendWait(company.email);
  const before = codesSentTo(testApp, company.email).length;
  const asked = post('/auth/step-up', { action, currentPassword: TEST_PASSWORD });
  const { challengeId } = (await asked.expect(202)).body as OtpChallenge;
  return { challengeId, code: await codeFor(testApp, company.email, before + 1) };
}
const signIn = (email: string, password: string) =>
  post('/auth/sign-in', { email, password, remember: true }, {} as ReturnType<typeof own>).set(
    'User-Agent',
    'Second device',
  );

describe('own details', () => {
  it('changes name and phone, and ignores what only an admin may change', async () => {
    const { id: userId, role } = company.session.user;
    const change = { nameAr: 'منى', nameEn: 'Mona', phone: '+20 100 000 0001' };
    const response = await testApp.http
      .patch('/api/me')
      .set(own())
      .send({ ...change, roleId: crypto.randomUUID(), jobTitle: 'CEO', email: 'x@example.test' })
      .expect(200);
    const profile = response.body as Profile;
    expect(profile).toMatchObject({
      id: userId,
      email: company.email,
      name: { ar: 'منى', en: 'Mona' },
      phone: '+201000000001',
      employment: { jobTitle: null, role: role.name },
    });
    const audit = await testApp.prisma.auditLog.findFirst({
      where: { entityId: userId, action: 'account.profile_updated' },
    });
    expect(audit).not.toBeNull();
  });

  it('refuses a phone that is not a mobile number in international form', async () => {
    const patch = (phone: string) =>
      testApp.http.patch('/api/me').set(own()).send({ nameAr: 'منى', nameEn: 'Mona', phone });
    for (const phone of ['01000000001', '+20 2 2000 0001', '+20 100 123', 'call me'])
      await patch(phone).expect(400);
    await patch('').expect(200);
  });

  it('BUG-B1 refuses an empty English name and saves nothing', async () => {
    const before = (await get('/me')).body as Profile;
    for (const nameEn of ['', '   ']) {
      const change = { nameAr: 'اسم آخر', nameEn, phone: '+201000000003' };
      const answer = await testApp.http.patch('/api/me').set(own()).send(change).expect(400);
      expect(JSON.stringify(answer.body)).toContain('nameEn');
    }
    const after = (await get('/me')).body as Profile;
    expect([after.name, after.phone]).toEqual([before.name, before.phone]);
  });

  it('saves the language at once and refuses others', async () => {
    const patch = (body: object) => testApp.http.patch('/api/me/preferences').set(own()).send(body);
    await patch({ locale: 'ar' }).expect(204);
    expect(((await get('/me')).body as Profile).locale).toBe('ar');
    await patch({ locale: 'fr' }).expect(400);
  });
});

describe('changing the password', () => {
  type Proof = Awaited<ReturnType<typeof stepUp>>;
  const change = (currentPassword: string, proof: Proof) =>
    withCookie(
      post('/auth/password/change', { currentPassword, newPassword: NEW_PASSWORD, stepUp: proof }),
    );

  it('needs the current one, ends the other sessions and keeps this device signed in', async () => {
    const other = await signIn(company.email, TEST_PASSWORD).expect(200);
    const otherToken = (other.body as Session).accessToken;
    const wrong = await change('not-my-password', await stepUp('change_password')).expect(422);
    expect(wrong.body).toMatchObject({ code: 'WRONG_PASSWORD' });
    const changed = await change(TEST_PASSWORD, await stepUp('change_password')).expect(200);
    await get('/auth/me', bearer((changed.body as Session).accessToken)).expect(200);
    await get('/auth/me', bearer(otherToken)).expect(401);
    const refresh = testApp.http.post('/api/auth/refresh');
    await withCookie(refresh, cookiesOf(other).get(REFRESH)?.value).expect(401);
    await signIn(company.email, TEST_PASSWORD).expect(401);
    await signIn(company.email, NEW_PASSWORD).expect(200);
    await mailTo(testApp, company.email, /password/i);
  });

  it('stops guessing after five tries', async () => {
    const guess = (currentPassword: string) =>
      post('/auth/step-up', { action: 'change_password', currentPassword });
    for (let attempt = 0; attempt < 5; attempt += 1) await guess('a-wrong-guess').expect(422);
    await guess(TEST_PASSWORD).expect(429);
  });
});

describe('changing the address', () => {
  const ask = (
    email: string,
    proof: Awaited<ReturnType<typeof stepUp>>,
    currentPassword = TEST_PASSWORD,
  ) => post('/me/email', { email, currentPassword, locale: 'ar', stepUp: proof });

  it('sends a code to the new address, then tells the old one', async () => {
    const email = uniqueEmail('new');
    await ask(email, await stepUp('change_email'), 'not-my-password').expect(422);
    const { challengeId } = (await ask(email, await stepUp('change_email')).expect(202))
      .body as OtpChallenge;
    expect(((await get('/me')).body as Profile).email).toBe(company.email);
    const code = await codeFor(testApp, email);
    // Both mails use the person's saved language, English here, not the Arabic of the page.
    expect((await mailTo(testApp, email, /code/i)).html).toContain('dir="ltr"');
    await post('/me/email/verify', { challengeId, code }).expect(204);
    expect(((await get('/me')).body as Profile).email).toBe(email);
    expect((await mailTo(testApp, company.email, /changed/i)).html).toContain('dir="ltr"');
    await signIn(email, TEST_PASSWORD).expect(200);
  });

  it('does not say that an address is taken, and tells its owner', async () => {
    const other = await signUpCompany(testApp);
    const answer = await ask(other.email, await stepUp('change_email')).expect(202);
    expect(Object.keys(answer.body as object).sort()).toEqual(['challengeId', 'resendInSeconds']);
    await mailTo(testApp, other.email, /already/i);
    expect(codesSentTo(testApp, other.email)).toHaveLength(1);
  });

  it('refuses a code that somebody else asked for', async () => {
    const email = uniqueEmail('new');
    const { challengeId } = (await ask(email, await stepUp('change_email')).expect(202))
      .body as OtpChallenge;
    const code = await codeFor(testApp, email);
    const stranger = bearer((await signUpCompany(testApp)).session.accessToken);
    await post('/me/email/verify', { challengeId, code }, stranger).expect(422);
  });
});

describe('signed-in devices', () => {
  it('lists them and signs the others out', async () => {
    const other = await signIn(company.email, TEST_PASSWORD).expect(200);
    const list = async () =>
      ((await withCookie(get('/auth/sessions')).expect(200)).body as ActiveSessionList).items;
    expect((await list()).map(({ current }) => current)).toEqual([true, false]);
    expect((await list())[1]?.device).toEqual({ browser: null, system: null, phone: false });
    const kept = await withCookie(
      post('/auth/sessions/sign-out-others', { stepUp: await stepUp('sign_out_others') }),
    ).expect(200);
    await get('/auth/me', bearer((other.body as Session).accessToken)).expect(401);
    const headers = bearer((kept.body as Session).accessToken);
    const now = await withCookie(
      get('/auth/sessions', headers),
      cookiesOf(kept).get(REFRESH)?.value,
    );
    expect((now.body as ActiveSessionList).items).toHaveLength(1);
  });

  it('does not accept the cookie of another person', async () => {
    const stranger = await signUpCompany(testApp);
    await withCookie(get('/auth/sessions'), stranger.refreshToken).expect(401);
  });
});

describe('profile pictures', () => {
  const id = () => company.session.user.id;
  const upload = (file: Buffer, name = 'me.jpg') =>
    testApp.http.post('/api/me/avatar').set(own()).attach('avatar', file, name);
  const picture = () =>
    sharp({ create: { width: 900, height: 500, channels: 3, background: '#4338ca' } });

  it('stores a small square WebP without the metadata of the original', async () => {
    const original = await picture()
      .withExif({ IFD0: { Copyright: 'SECRET-PLACE' } })
      .jpeg()
      .toBuffer();
    expect(original.includes('SECRET-PLACE')).toBe(true);
    await upload(original, '../../evil.php').expect(204);
    const response = await get(`/avatars/${id()}`).buffer(true).expect(200);
    expect(response.headers['content-type']).toBe('image/webp');
    expect(response.headers['cache-control']).toContain('private');
    const stored = response.body as Buffer;
    const { width, height, format, exif } = await sharp(stored).metadata();
    expect([width, height, format, exif]).toEqual([256, 256, 'webp', undefined]);
    const { versions } = (await get('/avatars')).body as AvatarIndex;
    expect(versions[id()]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ['a script named like a picture', Buffer.from('<script>alert(1)</script>'), 422],
    ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 422],
    [
      'an SVG that says WEBP',
      Buffer.from("<svg id='WEBP' xmlns='http://www.w3.org/2000/svg'/>"),
      422,
    ],
    ['a broken JPEG', Buffer.from('ffd8ffe000104a464946', 'hex'), 422],
    ['more than 2 MB', Buffer.alloc(AVATAR_MAX_BYTES + 1, 0xff), 413],
  ])('refuses %s', async (_, file, status) => {
    await upload(file).expect(status);
  });

  it('are shown inside the company only and can be removed', async () => {
    await upload(await picture().png().toBuffer()).expect(204);
    const colleague = bearer((await addPerson(testApp, company, 'employee')).token);
    await get(`/avatars/${id()}`, colleague).expect(200);
    const stranger = bearer((await signUpCompany(testApp)).session.accessToken);
    await get(`/avatars/${id()}`, stranger).expect(404);
    expect(((await get('/avatars', stranger)).body as AvatarIndex).versions).toEqual({});
    await testApp.http.get(`/api/avatars/${id()}`).expect(401);
    await testApp.http.delete('/api/me/avatar').set(own()).expect(204);
    await get(`/avatars/${id()}`).expect(404);
  });
});

it('needs a session for everything on the profile page', async () => {
  for (const path of ['/me', '/avatars', '/auth/sessions'])
    await testApp.http.get(`/api${path}`).expect(401);
});
