// Password resets and invites end to end, through the real mail queue with an in-memory mailbox: a code gives a pass
// that works once, expires, replaces older ones and ends old sessions; no answer tells who has an account.
import type {
  EmployeeFormOptions,
  EmployeeInput,
  EmployeeRow,
  OtpChallenge,
  PasswordPass,
  Session,
} from '@hrflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addPerson,
  codeFor,
  codesSentTo,
  createTestApp,
  mailTo,
  setRolePermissions,
  signUpCompany,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  withRefreshCookies,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

const NEW_PASSWORD = 'A-brand-new-passw0rd';

let testApp: TestApp;
let company: SignedInCompany;

beforeAll(async () => {
  testApp = await createTestApp();
});
beforeEach(async () => {
  company = await signUpCompany(testApp);
});
afterAll(async () => {
  await testApp.close();
});

const post = (path: string, body: object, ip = uniqueClientIp()) =>
  testApp.http.post(path).set('X-Forwarded-For', ip).send(body);
const forgot = (email: string, ip?: string) => post('/api/auth/password/forgot', { email }, ip);
const reset = (token: string, password = NEW_PASSWORD) =>
  post('/api/auth/password/reset', { token, password });
const signIn = (email: string, password: string) =>
  post('/api/auth/sign-in', { email, password, remember: false });
const mailsTo = (email: string) => testApp.outbox.filter((mail) => mail.to === email);

/** Asks for a code, reads it from the mailbox and exchanges it for the pass that allows a new password. */
async function passFor(email: string): Promise<string> {
  const codes = codesSentTo(testApp, email).length;
  await testApp.skipResendWait(email);
  const { challengeId } = (await forgot(email).expect(202)).body as OtpChallenge;
  const code = await codeFor(testApp, email, codes + 1);
  const answer = await post('/api/auth/password/verify', { challengeId, code }).expect(200);
  return (answer.body as PasswordPass).token;
}

/** Lets every mail queued so far be handled: a later one to another address has arrived. */
async function queueDrained(): Promise<void> {
  await signUpCompany(testApp);
}

describe('forgot password', () => {
  it('answers the same for known and unknown addresses and mails only the known one', async () => {
    const unknown = uniqueEmail('nobody');
    const [known, missing] = [await forgot(company.email), await forgot(unknown)];
    expect([known.status, missing.status]).toEqual([202, 202]);
    const shape = { challengeId: expect.any(String) as string, resendInSeconds: 60 };
    expect(known.body).toEqual(shape);
    expect(missing.body).toEqual(shape);
    await codeFor(testApp, company.email, 2);
    await queueDrained();
    expect(mailsTo(unknown)).toEqual([]);
    const ids = [known, missing].map(({ body }) => (body as OtpChallenge).challengeId);
    for (const challengeId of ids) {
      const wrong = await post('/api/auth/password/verify', { challengeId, code: '000000' });
      expect(wrong.body).toMatchObject({ code: 'OTP_INVALID' });
    }
  });

  it('stores only a hash of the pass', async () => {
    const token = await passFor(company.email);
    const rows = await testApp.prisma.passwordToken.findMany({
      where: { userId: company.session.user.id },
    });
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('writes to the person in the language of the page, not of the browser', async () => {
    const ask = testApp.http.post('/api/auth/password/forgot').set('Accept-Language', 'en-US');
    await ask.send({ email: company.email, locale: 'ar' }).expect(202);
    expect((await mailTo(testApp, company.email, /رمز/)).html).toContain('lang="ar"');
  });
});

describe('choosing a new password', () => {
  it('works once, replaces the password and ends every open session', async () => {
    const token = await passFor(company.email);
    await reset(token).expect(204);
    await signIn(company.email, TEST_PASSWORD).expect(401);
    await signIn(company.email, NEW_PASSWORD).expect(200);
    await testApp.http
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${company.session.accessToken}`)
      .expect(401);
    const refresh = testApp.http.post('/api/auth/refresh');
    await withRefreshCookies(refresh, company.refreshToken, company.csrfToken).expect(401);
    const again = await reset(token, 'Another-passw0rd').expect(410);
    expect(again.body).toMatchObject({ code: 'LINK_INVALID' });
    await mailTo(testApp, company.email, /password was changed|password changed/i);
  });

  it('lets only one of two simultaneous uses through', async () => {
    const token = await passFor(company.email);
    const answers = await Promise.all([reset(token), reset(token, 'The-other-passw0rd')]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([204, 410]);
  });

  it('refuses expired, replaced and made-up passes, and those of deactivated people', async () => {
    await reset('made-up').expect(410);
    const first = await passFor(company.email);
    const second = await passFor(company.email);
    await reset(first).expect(410);
    const userId = company.session.user.id;
    await testApp.prisma.user.update({ where: { id: userId }, data: { status: 'inactive' } });
    await reset(second).expect(410);
    await testApp.prisma.user.update({ where: { id: userId }, data: { status: 'active' } });
    await testApp.prisma.passwordToken.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    await reset(second).expect(410);
  });

  it('keeps the pass when the new password is too short', async () => {
    const token = await passFor(company.email);
    await reset(token, 'short').expect(400);
    await reset(token).expect(204);
  });

  it('lifts the lock that failed sign-ins put on the address', async () => {
    for (let count = 0; count < 5; count += 1) await signIn(company.email, 'wrong-password');
    await signIn(company.email, TEST_PASSWORD).expect(429);
    await reset(await passFor(company.email)).expect(204);
    await signIn(company.email, NEW_PASSWORD).expect(200);
  });
});

describe('mails sent by an admin', () => {
  const asAdmin = () => ({ Authorization: `Bearer ${company.session.accessToken}` });

  async function employeeInput(overrides: Partial<EmployeeInput> = {}): Promise<EmployeeInput> {
    const response = await testApp.http
      .get('/api/employees/form-options')
      .set(asAdmin())
      .expect(200);
    const options = response.body as EmployeeFormOptions;
    return {
      nameAr: 'منى <b>سعيد</b>',
      nameEn: 'Mona Said',
      email: uniqueEmail('invited'),
      phone: '',
      departmentId: options.departments[0]?.id ?? '',
      roleId: options.roles.find((role) => role.key === 'employee')?.id ?? '',
      joinedOn: '2026-12-01',
      active: true,
      ...overrides,
    };
  }
  async function add(input: EmployeeInput): Promise<EmployeeRow> {
    const response = await testApp.http
      .post('/api/employees')
      .set(asAdmin())
      .send(input)
      .expect(201);
    return response.body as EmployeeRow;
  }

  it('invites a new employee, who then signs in with the password they chose', async () => {
    const input = await employeeInput({ locale: 'ar' });
    const employee = await add(input);
    const invite = await mailTo(testApp, input.email, /accept-invite#/);
    expect(invite.html).toContain('منى &lt;b&gt;سعيد&lt;/b&gt;');
    expect(invite.html).not.toContain('<b>سعيد</b>');
    await reset(await passFor(input.email)).expect(204);
    const session = (await signIn(input.email, NEW_PASSWORD).expect(200)).body as Session;
    expect(session.user).toMatchObject({ id: employee.id, locale: 'ar' });
    const actions = await testApp.prisma.auditLog.findMany({
      where: { entityId: employee.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions.map((row) => row.action)).toEqual([
      'employee.created',
      'account.otp_sent',
      'account.otp_verified',
      'account.invite_accepted',
    ]);
  });

  it('waits with the invite until an inactive account is activated', async () => {
    const input = await employeeInput({ active: false });
    const employee = await add(input);
    await queueDrained();
    expect(mailsTo(input.email)).toEqual([]);
    await testApp.http.post(`/api/employees/${employee.id}/activate`).set(asAdmin()).expect(200);
    await mailTo(testApp, input.email, /accept-invite#/);
  });

  it('uses the language of the admin when the form names none', async () => {
    const userId = company.session.user.id;
    await testApp.prisma.user.update({ where: { id: userId }, data: { locale: 'ar' } });
    const input = await employeeInput();
    await add(input);
    expect((await mailTo(testApp, input.email, /accept-invite#/)).html).toContain('dir="rtl"');
  });

  it('cancels a confirmed code when the address changes and invites the new address', async () => {
    const input = await employeeInput();
    const employee = await add(input);
    const old = await passFor(input.email);
    const moved = { ...input, email: uniqueEmail('moved') };
    await testApp.http
      .patch(`/api/employees/${employee.id}`)
      .set(asAdmin())
      .send(moved)
      .expect(200);
    await reset(old).expect(410);
    await mailTo(testApp, moved.email, /accept-invite#/);
    await reset(await passFor(moved.email)).expect(204);
  });

  it('asks for a new password on request, or invites again while there is none yet', async () => {
    const input = await employeeInput();
    const employee = await add(input);
    const invites = () =>
      mailsTo(input.email).filter(({ text }) => text.includes('/accept-invite#'));
    const send = () =>
      testApp.http.post(`/api/employees/${employee.id}/password-link`).set(asAdmin()).expect(204);
    await send();
    await vi.waitFor(() => {
      expect(invites()).toHaveLength(2);
    });
    await reset(await passFor(input.email)).expect(204);
    await send();
    const mail = await mailTo(testApp, input.email, /forgot-password#/);
    expect(mail.text).not.toMatch(/^\d{6}$/m);
  });

  it('refuses people without pp.edit, other companies, and accounts above the caller', async () => {
    const employee = await add(await employeeInput());
    const path = (id: string) => `/api/employees/${id}/password-link`;
    const manager = await addPerson(testApp, company, 'manager');
    const asManager = { Authorization: `Bearer ${manager.token}` };
    await testApp.http.post(path(employee.id)).set(asManager).expect(403);
    await setRolePermissions(testApp, company, 'manager', ['pp.view', 'pp.edit', 'att.self']);
    await testApp.http.post(path(company.session.user.id)).set(asManager).expect(403);
    const other = await signUpCompany(testApp);
    await testApp.http
      .post(path(employee.id))
      .set({ Authorization: `Bearer ${other.session.accessToken}` })
      .expect(404);
  });
});
