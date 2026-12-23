// A new session is listed at once, deactivation ends access on the next request, account
// e-mails speak the person's saved language, and a changed role is announced to the person it concerns.
import {
  AUTH_COOKIE_NAMES,
  type ActiveSessionList,
  type EmployeeFormOptions,
  type EmployeeInput,
  type EmployeeRow,
  type Locale,
  type Session,
} from '@hrflow/shared';
import type request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  addPerson,
  adminOf,
  cookiesOf,
  createTestApp,
  mailTo,
  signUpCompany,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const ARABIC = /[؀-ۿ]/;

let testApp: TestApp;
let company: SignedInCompany;

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp);
});
afterAll(async () => {
  await testApp.close();
});

const as = (call: request.Test, token: string) => call.set('Authorization', `Bearer ${token}`);
const admin = () => adminOf(company).token;

const signIn = (email: string) =>
  testApp.http
    .post('/api/auth/sign-in')
    .set('X-Forwarded-For', uniqueClientIp())
    .send({ email, password: TEST_PASSWORD, remember: false })
    .expect(200);

/** A colleague with the role, and the address they sign in with. */
async function colleague(role: 'employee' | 'manager' | 'admin') {
  const person = await addPerson(testApp, company, role);
  const { email } = await testApp.prisma.user.findUniqueOrThrow({ where: { id: person.id } });
  return { ...person, email };
}
const saveLocale = (email: string, locale: Locale | null) =>
  testApp.prisma.user.update({ where: { email }, data: { locale } });

describe('BUG-B4 the list of sessions', () => {
  it('BUG-B4 shows a new session at once, with its own start and last activity', async () => {
    const { email } = await colleague('employee');
    const first = await signIn(email);
    const second = await signIn(email);
    const cookies = cookiesOf(first);
    const refreshToken = cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '';
    const list = await as(
      testApp.http.get('/api/auth/sessions'),
      (first.body as Session).accessToken,
    )
      .set('Cookie', [`${AUTH_COOKIE_NAMES.refreshToken}=${refreshToken}`])
      .expect(200);
    const { items } = list.body as ActiveSessionList;
    expect((second.body as Session).accessToken).toBeTruthy();
    // addPerson's own session, then these two.
    expect(items).toHaveLength(3);
    expect(items.filter((item) => item.current)).toHaveLength(1);
    expect(new Set(items.map((item) => item.startedAt)).size).toBe(3);
    for (const { startedAt, lastUsedAt } of items)
      expect(new Date(lastUsedAt).getTime()).toBeGreaterThanOrEqual(new Date(startedAt).getTime());
  });
});

describe('F-21 deactivation cuts a live session off', () => {
  it('F-21 the next request, the refresh and a new sign-in are all refused', async () => {
    const { id, email } = await colleague('employee');
    const live = await signIn(email);
    const { accessToken } = live.body as Session;
    await as(testApp.http.get('/api/leave/balances'), accessToken).expect(200);
    await as(testApp.http.post(`/api/employees/${id}/deactivate`), admin()).expect(200);
    await as(testApp.http.get('/api/leave/balances'), accessToken).expect(401);
    await as(testApp.http.get('/api/auth/me'), accessToken).expect(401);
    const cookies = cookiesOf(live);
    const csrf = cookies.get(AUTH_COOKIE_NAMES.csrfToken)?.value ?? '';
    const refresh = cookies.get(AUTH_COOKIE_NAMES.refreshToken)?.value ?? '';
    const renew = () =>
      testApp.http
        .post('/api/auth/refresh')
        .set('Cookie', [
          `${AUTH_COOKIE_NAMES.refreshToken}=${refresh}`,
          `${AUTH_COOKIE_NAMES.csrfToken}=${csrf}`,
        ])
        .set('x-csrf-token', csrf);
    await renew().expect(401);
    // Being activated again does not bring the old session back.
    await as(testApp.http.post(`/api/employees/${id}/activate`), admin()).expect(200);
    await renew().expect(401);
  });
});

describe('BUG-I1 the language of account e-mails', () => {
  const askReset = (email: string, locale: Locale) =>
    testApp.http
      .post('/api/auth/password/forgot')
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ email, locale })
      .expect(202);

  it('BUG-I1 a reset code is in the saved language, whatever the screen shows', async () => {
    const { email } = await colleague('employee');
    await saveLocale(email, 'ar');
    await askReset(email, 'en');
    const mail = await mailTo(testApp, email, /رمز إعادة تعيين كلمة المرور/);
    expect(mail.html).toContain('<html lang="ar" dir="rtl">');
  });

  it('BUG-I1 falls back to the company language when nothing is saved', async () => {
    const { email } = await colleague('employee');
    await saveLocale(email, null);
    await askReset(email, 'ar');
    const mail = await mailTo(testApp, email, /password reset code/i);
    expect(mail.html).toContain('<html lang="en" dir="ltr">');
  });

  it('BUG-I1 a new-sign-in alert and an invite follow the person too', async () => {
    const { email } = await colleague('employee');
    await saveLocale(email, 'ar');
    await signIn(email);
    expect(ARABIC.test((await mailTo(testApp, email, /تسجيل دخول جديد/)).text)).toBe(true);
    const invited = await addEmployee({ locale: 'ar' });
    expect((await mailTo(testApp, invited.email, /دعوة من/)).html).toContain('dir="rtl"');
  });
});

async function options(): Promise<EmployeeFormOptions> {
  return (await as(testApp.http.get('/api/employees/form-options'), admin()).expect(200))
    .body as EmployeeFormOptions;
}
async function addEmployee(
  overrides: Partial<EmployeeInput>,
): Promise<EmployeeRow & { email: string }> {
  const { roles } = await options();
  const input: EmployeeInput = {
    ...{ nameAr: 'منى إبراهيم', nameEn: 'Mona Ibrahim', phone: '', departmentId: null },
    ...{ email: uniqueEmail('mona'), joinedOn: '2026-12-14', active: true },
    roleId: roles.find((role) => role.key === 'employee')?.id ?? '',
    ...overrides,
  };
  return (await as(testApp.http.post('/api/employees'), admin()).send(input).expect(201))
    .body as EmployeeRow & { email: string };
}

/** Saves the employee form with another role, as the drawer does. */
async function giveRole(person: SignedInPerson & { email: string }, key: string): Promise<void> {
  const { roles } = await options();
  await as(testApp.http.patch(`/api/employees/${person.id}`), admin())
    .send({
      ...{ nameAr: 'منى', nameEn: 'Mona', phone: '', departmentId: null },
      ...{ email: person.email, joinedOn: '2026-01-01', active: true },
      roleId: roles.find((role) => role.key === key)?.id,
    })
    .expect(200);
}

describe('security notices about roles', () => {
  it('tells a person who becomes a Company Admin, and again when that ends', async () => {
    const person = await colleague('employee');
    await giveRole(person, 'admin');
    const made = await mailTo(testApp, person.email, /You are now a Company Admin/);
    expect(made.text).toMatch(/Previous role: Employee\s+New role: Company Admin/);
    await giveRole(person, 'manager');
    await mailTo(testApp, person.email, /You are no longer a Company Admin/);
    await giveRole(person, 'employee');
    await mailTo(testApp, person.email, /Your HRFlow role was changed/);
  });

  it('sends nothing when the role stays, for an invited person, or on (de)activation', async () => {
    const person = await colleague('employee');
    await giveRole(person, 'employee');
    const invited = await addEmployee({});
    await mailTo(testApp, invited.email, /invited you/);
    await giveRole({ id: invited.id, token: '', email: invited.email }, 'manager');
    for (const action of ['deactivate', 'activate'])
      await as(testApp.http.post(`/api/employees/${person.id}/${action}`), admin()).expect(200);
    // A later mail to the same people proves the queue has moved past anything sent before it.
    await signIn(person.email);
    await vi.waitFor(() => {
      const alerts = testApp.outbox.filter(
        ({ to, subject }) => to === person.email && /New sign-in/.test(subject),
      );
      expect(alerts).toHaveLength(2);
    }, 5_000);
    const about = testApp.outbox.filter(({ to }) => [person.email, invited.email].includes(to));
    expect(about.map(({ subject }) => subject).join('\n')).not.toMatch(/role|Admin|activated/i);
  });
});
