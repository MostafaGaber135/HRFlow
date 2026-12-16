// Proves tenant isolation on a real database: with company A's context, company B's rows cannot be read,
// changed or deleted, even by their exact ids (IDOR), and a forged company id in a token is rejected.
import { SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runWithRequestContext } from '../src/tenancy/request-context.js';
import { TenantPrismaService, type TenantClient } from '../src/tenancy/tenant-prisma.service.js';
import {
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;
let tenant: TenantPrismaService;

const idOf = (company: SignedInCompany) => company.session.user.company.id;
const userOf = (company: SignedInCompany) => company.session.user.id;

function asCompany<Result>(
  company: SignedInCompany,
  work: (db: TenantClient) => Promise<Result>,
): Promise<Result> {
  // Prisma queries are lazy: they must be awaited inside the context, exactly as inside a request.
  return runWithRequestContext({ companyId: idOf(company), userId: userOf(company) }, async () => {
    const result = await work(tenant.db);
    return result;
  });
}

async function createLeaveRequestFor(company: SignedInCompany) {
  const leaveType = await testApp.prisma.leaveType.findFirstOrThrow({
    where: { companyId: idOf(company), key: 'annual' },
  });
  return testApp.prisma.leaveRequest.create({
    data: {
      companyId: idOf(company),
      code: `R-${String(Date.now()).slice(-6)}`,
      userId: userOf(company),
      leaveTypeId: leaveType.id,
      startDate: new Date('2026-12-20T00:00:00Z'),
      endDate: new Date('2026-12-21T00:00:00Z'),
      workingDays: 2,
      reason: 'Family visit',
      status: 'pending',
    },
  });
}

beforeAll(async () => {
  testApp = await createTestApp();
  tenant = testApp.app.get(TenantPrismaService);
  companyA = await signUpCompany(testApp, { companyName: 'Company A' });
  companyB = await signUpCompany(testApp, { companyName: 'Company B' });
});

afterAll(async () => {
  await testApp.close();
});

describe('tenant-scoped database client', () => {
  it('cannot read another company’s user by id', async () => {
    const found = await asCompany(companyA, (db) =>
      db.user.findUnique({ where: { id: userOf(companyB) } }),
    );
    expect(found).toBeNull();
  });

  it('lists only its own company’s rows', async () => {
    const users = await asCompany(companyA, (db) =>
      db.user.findMany({ select: { companyId: true } }),
    );
    expect(users.length).toBeGreaterThan(0);
    expect(users.every((user) => user.companyId === idOf(companyA))).toBe(true);
  });

  it('cannot read another company’s leave request by guessing its id (IDOR)', async () => {
    const request = await createLeaveRequestFor(companyB);
    const found = await asCompany(companyA, (db) =>
      db.leaveRequest.findFirst({ where: { id: request.id } }),
    );
    expect(found).toBeNull();
  });

  it('cannot update another company’s rows', async () => {
    const request = await createLeaveRequestFor(companyB);
    await expect(
      asCompany(companyA, (db) =>
        db.leaveRequest.update({ where: { id: request.id }, data: { status: 'approved' } }),
      ),
    ).rejects.toThrow();
    const bulk = await asCompany(companyA, (db) =>
      db.leaveRequest.updateMany({ where: { id: request.id }, data: { status: 'approved' } }),
    );
    expect(bulk.count).toBe(0);
    const unchanged = await testApp.prisma.leaveRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    expect(unchanged.status).toBe('pending');
  });

  it('cannot delete another company’s rows', async () => {
    const request = await createLeaveRequestFor(companyB);
    await expect(
      asCompany(companyA, (db) => db.leaveRequest.delete({ where: { id: request.id } })),
    ).rejects.toThrow();
    const bulk = await asCompany(companyA, (db) =>
      db.leaveRequest.deleteMany({ where: { id: request.id } }),
    );
    expect(bulk.count).toBe(0);
    expect(
      await testApp.prisma.leaveRequest.findUnique({ where: { id: request.id } }),
    ).not.toBeNull();
  });

  it('writes new rows into its own company even when another companyId is supplied', async () => {
    const department = await asCompany(companyA, (db) =>
      db.department.create({
        data: { companyId: idOf(companyB), code: 'qa', nameAr: 'الجودة', nameEn: 'QA' },
      }),
    );
    expect(department.companyId).toBe(idOf(companyA));
  });

  it('sees only its own company record', async () => {
    const companies = await asCompany(companyA, (db) =>
      db.company.findMany({ select: { id: true } }),
    );
    expect(companies).toEqual([{ id: idOf(companyA) }]);
  });

  it('refuses to run tenant queries outside an authenticated request', async () => {
    await expect(tenant.db.user.findMany()).rejects.toThrow(/Tenant context is missing/);
  });
});

describe('tenant isolation over HTTP', () => {
  it('counts only the caller’s own unread notifications', async () => {
    await testApp.prisma.notification.create({
      data: {
        companyId: idOf(companyB),
        recipientId: userOf(companyB),
        messageKey: 'attendance.checkInReminder',
      },
    });
    const forA = await testApp.http
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${companyA.session.accessToken}`)
      .expect(200);
    expect(forA.body).toEqual({ unread: 0 });
    const forB = await testApp.http
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${companyB.session.accessToken}`)
      .expect(200);
    expect(forB.body).toEqual({ unread: 1 });
  });

  it('rejects a token whose company id was switched, even when correctly signed', async () => {
    const key = new TextEncoder().encode(testApp.environment.JWT_ACCESS_SECRET);
    const forged = await new SignJWT({ cid: idOf(companyB) })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userOf(companyA))
      .setIssuer('hrflow-api')
      .setAudience('hrflow-web')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(key);
    await testApp.http.get('/api/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
  });

  it('rejects an unsigned token (alg none)', async () => {
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'none' })}.${encode({ sub: userOf(companyA), cid: idOf(companyA) })}.`;
    await testApp.http.get('/api/auth/me').set('Authorization', `Bearer ${unsigned}`).expect(401);
  });
});
