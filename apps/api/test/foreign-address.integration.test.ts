// BUG-F2: an admin cannot find out that an address has an account in another company. Adding it looks like any other
// success, nobody is added, and the person who has the address is told.
import type { ApiError, EmployeeFormOptions, EmployeeList, EmployeeRow } from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AUTH_RATE_RULES, throttleKeys } from '../src/auth/auth-throttle.js';
import { FOREIGN_ADDRESS_ACTION } from '../src/employees/foreign-address.service.js';
import {
  adminOf,
  createTestApp,
  mailTo,
  signUpCompany,
  uniqueClientIp,
  uniqueEmail,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';
import { RateLimiter } from '../src/security/rate-limiter.js';

let testApp: TestApp;
let company: SignedInCompany;
let roleId: string;

const token = (of: SignedInCompany) => `Bearer ${adminOf(of).token}`;
const form = (email: string) => ({
  ...{ nameAr: 'منى إبراهيم', nameEn: 'Mona Ibrahim', phone: '', departmentId: null, roleId },
  ...{ email, joinedOn: '2026-12-14', active: true, jobTitle: 'Designer' },
});
const add = (email: string, ip = uniqueClientIp()) =>
  testApp.http
    .post('/api/employees')
    .set('Authorization', token(company))
    .set('X-Forwarded-For', ip)
    .send(form(email));
const list = async () =>
  (await testApp.http.get('/api/employees').set('Authorization', token(company)).expect(200))
    .body as EmployeeList;

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp, { companyName: 'Curious company' });
  const options = await testApp.http
    .get('/api/employees/form-options')
    .set('Authorization', token(company))
    .expect(200);
  const { roles } = options.body as EmployeeFormOptions;
  roleId = roles.find((role) => role.key === 'employee')?.id ?? '';
});
afterAll(async () => {
  await testApp.close();
});

describe('BUG-F2 an address of another company', () => {
  it('BUG-F2 is answered exactly like a new person, but nobody is added', async () => {
    const other = await signUpCompany(testApp);
    const before = await list();
    const refused = await add(other.email).expect(201);
    expect(await list()).toEqual(before);
    const real = await add(uniqueEmail('new')).expect(201);
    const shape = ({ id: _id, email: _email, inviteExpiresAt, ...rest }: EmployeeRow) => ({
      ...rest,
      expires: typeof inviteExpiresAt,
    });
    expect(shape(refused.body as EmployeeRow)).toEqual(shape(real.body as EmployeeRow));
    expect((refused.body as EmployeeRow).email).toBe(other.email);
    expect(Object.keys(refused.body as object)).toEqual(Object.keys(real.body as object));
    const headerNames = ({ headers }: { headers: object }) => Object.keys(headers).sort();
    expect(headerNames(refused)).toEqual(headerNames(real));
    const untouched = await testApp.prisma.user.findUniqueOrThrow({
      where: { email: other.email },
    });
    expect(untouched.companyId).toBe(other.session.user.company.id);
  });

  it('BUG-F2 tells the person, names no company, and leaves only a hash in the audit table', async () => {
    const other = await signUpCompany(testApp);
    await add(other.email).expect(201);
    const mail = await mailTo(testApp, other.email, /Another company tried to add your email/);
    expect(mail.text).toContain('we took no action');
    expect(mail.text).not.toContain('Curious company');
    const invites = testApp.outbox.filter(
      ({ to, subject }) => to === other.email && /invited you/.test(subject),
    );
    expect(invites).toEqual([]);
    const entry = await testApp.prisma.auditLog.findFirstOrThrow({
      where: { action: FOREIGN_ADDRESS_ACTION, actorId: adminOf(company).id },
      orderBy: { createdAt: 'desc' },
    });
    expect(JSON.stringify(entry)).not.toContain(other.email);
  });

  it('BUG-F2 changing somebody’s address to it saves the rest and says nothing either', async () => {
    const other = await signUpCompany(testApp);
    const email = uniqueEmail('steady');
    const { id } = (await add(email).expect(201)).body as EmployeeRow;
    const saved = await testApp.http
      .patch(`/api/employees/${id}`)
      .set('Authorization', token(company))
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ ...form(other.email), jobTitle: 'Lead designer' })
      .expect(200);
    expect(saved.body).toMatchObject({ email: other.email, jobTitle: 'Lead designer' });
    const row = (await list()).items.find((item) => item.id === id);
    expect(row).toMatchObject({ email, jobTitle: 'Lead designer' });
  });

  it('keeps answering 409 for a duplicate inside the same company', async () => {
    const email = uniqueEmail('twice');
    await add(email).expect(201);
    expect((await add(email).expect(409)).body).toMatchObject({ code: 'EMAIL_TAKEN' });
  });
});

describe('BUG-F2 the limit on invites', () => {
  it('stops an admin after 20 in an hour and says for how long, whatever their IP address', async () => {
    const busy = await signUpCompany(testApp);
    const options = await testApp.http
      .get('/api/employees/form-options')
      .set('Authorization', token(busy))
      .expect(200);
    const busyRole = (options.body as EmployeeFormOptions).roles[0]?.id;
    const attempt = () =>
      testApp.http
        .post('/api/employees')
        .set('Authorization', token(busy))
        .set('X-Forwarded-For', uniqueClientIp())
        .send({ ...form(busy.email), roleId: busyRole });
    for (let count = 0; count < 20; count += 1) await attempt().expect(409);
    const refused = (await attempt().expect(429)).body as ApiError;
    expect(refused.code).toBe('RATE_LIMITED');
    expect(refused.retryAfterSeconds).toBeGreaterThan(3000);
  });

  it('BUG-F2 stops one IP address after 20, whoever is asking', async () => {
    const ip = uniqueClientIp();
    const limiter = testApp.app.get(RateLimiter);
    for (let count = 0; count < 20; count += 1)
      await limiter.hit(throttleKeys.invitesByIp(ip), AUTH_RATE_RULES.invitesPerIp);
    const refused = await add(uniqueEmail('same-ip'), ip).expect(429);
    expect(refused.body).toMatchObject({ code: 'RATE_LIMITED' });
  });
});
