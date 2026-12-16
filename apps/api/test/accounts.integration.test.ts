// Password resets and invites end to end, through the real mail queue with an in-memory mailbox: links work once,
// expire, replace each other, end old sessions, and never reveal whether an address has an account.
import type { EmployeeFormOptions, EmployeeInput, EmployeeRow, Session } from '@hrflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addPerson,
  createTestApp,
  setRolePermissions,
  signUpCompany,
  TEST_PASSWORD,
  uniqueClientIp,
  uniqueEmail,
  withRefreshCookies,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

const NEW_PASSWORD = 'a-brand-new-password';
const RESET_MAILS_PER_HOUR = 3;
const FORGOT_REQUESTS_PER_IP = 10;
const MAIL_WAIT = { timeout: 5_000, interval: 20 };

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

/** Waits for the nth mail to an address and returns its page and token. */
async function linkFrom(email: string, nth = 1): Promise<{ page: string; token: string }> {
  await vi.waitFor(() => {
    expect(mailsTo(email).length).toBeGreaterThanOrEqual(nth);
  }, MAIL_WAIT);
  const url = new URL(/https?:\/\/\S+/.exec(mailsTo(email)[nth - 1]?.text ?? '')?.[0] ?? '');
  return { page: url.pathname, token: url.hash.slice(1) };
}

/** Lets every mail queued so far be handled: a later one to another address has arrived. */
async function queueDrained(): Promise<void> {
  const marker = await signUpCompany(testApp);
  await forgot(marker.email).expect(204);
  await linkFrom(marker.email);
}

describe('forgot password', () => {
  it('answers the same for known and unknown addresses and mails only the known one', async () => {
    const unknown = uniqueEmail('nobody');
    const [known, missing] = [await forgot(company.email), await forgot(unknown)];
    expect([known.status, missing.status]).toEqual([204, 204]);
    expect(known.body).toEqual(missing.body);
    expect((await linkFrom(company.email)).page).toBe('/reset-password');
    await queueDrained();
    expect(mailsTo(unknown)).toEqual([]);
  });

  it('stores only a hash of the token', async () => {
    await forgot(company.email).expect(204);
    const { token } = await linkFrom(company.email);
    const rows = await testApp.prisma.passwordToken.findMany({
      where: { userId: company.session.user.id },
    });
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('sends at most three mails an hour to one address, without saying so', async () => {
    for (let count = 0; count <= RESET_MAILS_PER_HOUR; count += 1)
      await forgot(company.email).expect(204);
    await queueDrained();
    expect(mailsTo(company.email)).toHaveLength(RESET_MAILS_PER_HOUR);
  });

  it('limits requests per IP address', async () => {
    const ip = uniqueClientIp();
    for (let count = 0; count < FORGOT_REQUESTS_PER_IP; count += 1)
      await forgot(uniqueEmail('flood'), ip).expect(204);
    const blocked = await forgot(uniqueEmail('flood'), ip).expect(429);
    expect(blocked.body).toMatchObject({ code: 'RATE_LIMITED' });
  });
});

describe('setting the password with a link', () => {
  it('works once, replaces the password and ends every open session', async () => {
    await forgot(company.email).expect(204);
    const { token } = await linkFrom(company.email);
    await reset(token).expect(204);
    await signIn(company.email, TEST_PASSWORD).expect(401);
    await signIn(company.email, NEW_PASSWORD).expect(200);
    await testApp.http
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${company.session.accessToken}`)
      .expect(401);
    const refresh = testApp.http.post('/api/auth/refresh');
    await withRefreshCookies(refresh, company.refreshToken, company.csrfToken).expect(401);
    const again = await reset(token, 'another-password').expect(410);
    expect(again.body).toMatchObject({ code: 'LINK_INVALID' });
  });

  it('lets only one of two simultaneous uses through', async () => {
    await forgot(company.email).expect(204);
    const { token } = await linkFrom(company.email);
    const answers = await Promise.all([reset(token), reset(token, 'the-other-password')]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([204, 410]);
  });

  it('refuses expired, replaced and made-up links, and those of deactivated people', async () => {
    await reset('made-up').expect(410);
    await forgot(company.email).expect(204);
    const first = await linkFrom(company.email);
    await forgot(company.email).expect(204);
    const second = await linkFrom(company.email, 2);
    await reset(first.token).expect(410);
    const userId = company.session.user.id;
    await testApp.prisma.user.update({ where: { id: userId }, data: { status: 'inactive' } });
    await reset(second.token).expect(410);
    await testApp.prisma.user.update({ where: { id: userId }, data: { status: 'active' } });
    await testApp.prisma.passwordToken.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    await reset(second.token).expect(410);
  });

  it('keeps the link when the new password is too short', async () => {
    await forgot(company.email).expect(204);
    const { token } = await linkFrom(company.email);
    await reset(token, 'short').expect(400);
    await reset(token).expect(204);
  });

  it('lifts the lock that failed sign-ins put on the address', async () => {
    for (let count = 0; count < 5; count += 1) await signIn(company.email, 'wrong-password');
    await signIn(company.email, TEST_PASSWORD).expect(429);
    await forgot(company.email).expect(204);
    await reset((await linkFrom(company.email)).token).expect(204);
    await signIn(company.email, NEW_PASSWORD).expect(200);
  });
});

describe('links sent by an admin', () => {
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
    const input = await employeeInput();
    const employee = await add(input);
    const { page, token } = await linkFrom(input.email);
    expect(page).toBe('/accept-invite');
    expect(mailsTo(input.email)[0]?.html).toContain('منى &lt;b&gt;سعيد&lt;/b&gt;');
    await reset(token).expect(204);
    const session = (await signIn(input.email, NEW_PASSWORD).expect(200)).body as Session;
    expect(session.user.id).toBe(employee.id);
    const actions = await testApp.prisma.auditLog.findMany({
      where: { entityId: employee.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(actions.map((row) => row.action)).toEqual([
      'employee.created',
      'account.invite_accepted',
    ]);
  });

  it('waits with the invite until an inactive account is activated', async () => {
    const input = await employeeInput({ active: false });
    const employee = await add(input);
    await queueDrained();
    expect(mailsTo(input.email)).toEqual([]);
    await testApp.http.post(`/api/employees/${employee.id}/activate`).set(asAdmin()).expect(200);
    expect((await linkFrom(input.email)).page).toBe('/accept-invite');
  });

  it('cancels a link when the address changes and invites the new address', async () => {
    const input = await employeeInput();
    const employee = await add(input);
    const old = await linkFrom(input.email);
    const moved = { ...input, email: uniqueEmail('moved') };
    await testApp.http
      .patch(`/api/employees/${employee.id}`)
      .set(asAdmin())
      .send(moved)
      .expect(200);
    await reset(old.token).expect(410);
    await reset((await linkFrom(moved.email)).token).expect(204);
  });

  it('sends a reset link on request, and an invite while the person has no password yet', async () => {
    const input = await employeeInput();
    const employee = await add(input);
    const { token } = await linkFrom(input.email);
    const send = () =>
      testApp.http.post(`/api/employees/${employee.id}/password-link`).set(asAdmin()).expect(204);
    await send();
    expect((await linkFrom(input.email, 2)).page).toBe('/accept-invite');
    await reset(token).expect(410);
    await reset((await linkFrom(input.email, 2)).token).expect(204);
    await send();
    expect((await linkFrom(input.email, 3)).page).toBe('/reset-password');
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
