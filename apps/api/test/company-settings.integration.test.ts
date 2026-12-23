// Company settings on a real database: what is saved and audited, which permission opens which part, and that the
// leave policy never goes below the legal baseline (Law 14 of 2025, pending legal review).
import {
  DEFAULT_LEAVE_POLICY,
  LEGAL_BASELINE,
  type CompanySettings,
  type DepartmentSummary,
  type EmployeeFormOptions,
  type UpdateCompanySettings,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  addPerson,
  adminOf,
  createTestApp,
  setRolePermissions,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const PATH = '/api/company/settings';
const WORKPLACE = {
  workingWeekdays: [6, 0, 1, 2, 3],
  workStart: '08:30',
  workEnd: '16:30',
  gracePeriodMinutes: 10,
  address: { ar: 'شارع النموذج', en: 'Sample Street' },
  officeRestricted: true,
  office: { latitude: 30.0074, longitude: 31.4913 },
  radiusMeters: 200,
};
/** More generous than the law, which a company may always be. */
const LEAVE_POLICY = {
  ...DEFAULT_LEAVE_POLICY,
  annual: { ...DEFAULT_LEAVE_POLICY.annual, days: 25 },
  leaveYearStartMonth: 7,
};
const BASELINE = { ...DEFAULT_LEAVE_POLICY, baselineVersion: LEGAL_BASELINE.version };

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;

const read = (who: SignedInPerson) =>
  testApp.http.get(PATH).set('Authorization', `Bearer ${who.token}`);
const save = (who: SignedInPerson, body: UpdateCompanySettings | object) =>
  testApp.http.put(PATH).set('Authorization', `Bearer ${who.token}`).send(body);

beforeAll(async () => {
  testApp = await createTestApp();
  vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(new Date('2026-12-14T06:52:10Z'));
  companyA = await signUpCompany(testApp, { companyName: 'Settings A' });
  companyB = await signUpCompany(testApp, { companyName: 'Settings B' });
});

afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('company settings', () => {
  it("starts with the design's defaults and no office", async () => {
    const body = (await read(adminOf(companyA)).expect(200)).body as CompanySettings;
    expect(body.workplace).toMatchObject({
      workingWeekdays: [0, 1, 2, 3, 4],
      workStart: '09:00',
      gracePeriodMinutes: 15,
      officeRestricted: true,
      office: null,
      radiusMeters: 150,
    });
    expect(body.leavePolicy).toEqual(BASELINE);
  });

  it('saves both parts, writes the audit log, and leaves the other company alone', async () => {
    const admin = adminOf(companyA);
    const body = (
      await save(admin, { workplace: WORKPLACE, leavePolicy: LEAVE_POLICY }).expect(200)
    ).body as CompanySettings;
    expect(body.workplace).toEqual({ ...WORKPLACE, workingWeekdays: [0, 1, 2, 3, 6] });
    expect(body.leavePolicy).toEqual({ ...LEAVE_POLICY, baselineVersion: LEGAL_BASELINE.version });
    const audit = await testApp.prisma.auditLog.findMany({
      where: { companyId: companyA.session.user.company.id, entityType: 'company' },
    });
    expect(audit.map((row) => row.action).sort()).toEqual([
      'company.created',
      'company.leave_policy_updated',
      'company.workplace_updated',
    ]);
    const other = (await read(adminOf(companyB))).body as CompanySettings;
    expect(other.workplace?.workStart).toBe('09:00');
    expect(other.leavePolicy).toEqual(BASELINE);
  });

  it('tells the other policy managers once, and not when nothing changed', async () => {
    const companyId = companyB.session.user.company.id;
    const otherAdmin = await addPerson(testApp, companyB, 'admin');
    await save(adminOf(companyB), { leavePolicy: LEAVE_POLICY }).expect(200);
    await save(adminOf(companyB), { leavePolicy: LEAVE_POLICY }).expect(200);
    const notices = await testApp.prisma.notification.findMany({
      where: { companyId, messageKey: 'policy.leaveRulesUpdated' },
    });
    expect(notices.map((row) => row.recipientId)).toEqual([otherAdmin.id]);
  });

  it.each([
    ['annual.days', { annual: { ...DEFAULT_LEAVE_POLICY.annual, days: 20 } }],
    ['annual.seniorDays', { annual: { ...DEFAULT_LEAVE_POLICY.annual, seniorDays: 29 } }],
    ['annual.disabilityDays', { annual: { ...DEFAULT_LEAVE_POLICY.annual, disabilityDays: 44 } }],
    ['casual.maxDaysPerYear', { casual: { ...DEFAULT_LEAVE_POLICY.casual, maxDaysPerYear: 6 } }],
    ['maternity.months', { maternity: { ...DEFAULT_LEAVE_POLICY.maternity, months: 3 } }],
    ['hajj.calendarDays', { hajj: { calendarDays: 29 } }],
    ['settleWithinYears', { settleWithinYears: 4 }],
    ['exam.noticeDays', { exam: { noticeDays: 11 } }],
  ])('refuses %s below the legal minimum, and names it', async (field, change) => {
    const admin = adminOf(companyA);
    const before = (await read(admin)).body as CompanySettings;
    const refused = await save(admin, { leavePolicy: { ...LEAVE_POLICY, ...change } }).expect(400);
    expect(refused.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      fields: { [`leavePolicy.${field}`]: 'below_legal_minimum' },
    });
    expect(((await read(admin)).body as CompanySettings).leavePolicy).toEqual(before.leavePolicy);
  });

  it('lifts a stored value below the baseline when it is read', async () => {
    const company = await signUpCompany(testApp, { companyName: 'Settings old' });
    const id = company.session.user.company.id;
    await testApp.prisma.company.update({
      where: { id },
      data: { leavePolicy: { annual: { days: 15 }, casual: { maxDaysPerYear: 6 } } },
    });
    const body = (await read(adminOf(company))).body as CompanySettings;
    expect(body.leavePolicy?.annual.days).toBe(21);
    expect(body.leavePolicy?.casual.maxDaysPerYear).toBe(7);
  });

  it('refuses invalid settings without changing anything', async () => {
    const admin = adminOf(companyA);
    for (const change of [{ workEnd: '08:00' }, { radiusMeters: 5000 }, { workingWeekdays: [] }])
      await save(admin, { workplace: { ...WORKPLACE, ...change } }).expect(400);
    const body = (await read(admin)).body as CompanySettings;
    expect(body.workplace?.radiusMeters).toBe(200);
  });
});

describe('permissions', () => {
  it('opens each part with its own key only', async () => {
    const company = await signUpCompany(testApp, { companyName: 'Settings C' });
    const manager = await addPerson(testApp, company, 'manager');
    await read(manager).expect(403);
    await setRolePermissions(testApp, company, 'manager', ['lv.pol']);
    const body = (await read(manager).expect(200)).body as CompanySettings;
    expect(body.workplace).toBeNull();
    expect(body.leavePolicy).not.toBeNull();
    await save(manager, { leavePolicy: LEAVE_POLICY }).expect(200);
    await save(manager, { workplace: WORKPLACE, leavePolicy: LEAVE_POLICY }).expect(403);
    await setRolePermissions(testApp, company, 'manager', ['co.set']);
    await save(manager, { leavePolicy: LEAVE_POLICY }).expect(403);
    await save(manager, { workplace: WORKPLACE }).expect(200);
  });
});

describe('adding a department', () => {
  const add = (who: SignedInPerson, body: object) =>
    testApp.http.post('/api/departments').set('Authorization', `Bearer ${who.token}`).send(body);
  const departmentsOf = async (who: SignedInPerson) =>
    (
      (
        await testApp.http
          .get('/api/employees/form-options')
          .set('Authorization', `Bearer ${who.token}`)
          .expect(200)
      ).body as EmployeeFormOptions
    ).departments;

  it('is for the company admin, lands in this company only, and is audited', async () => {
    const admin = adminOf(companyA);
    const created = await add(admin, { nameAr: 'الجودة', nameEn: '' }).expect(201);
    const department = created.body as DepartmentSummary;
    expect(department.name).toEqual({ ar: 'الجودة', en: 'الجودة' });
    expect((await departmentsOf(admin)).map(({ id }) => id)).toContain(department.id);
    expect((await departmentsOf(adminOf(companyB))).map(({ id }) => id)).not.toContain(
      department.id,
    );
    const audit = await testApp.prisma.auditLog.findFirst({
      where: { entityId: department.id, action: 'department.created' },
    });
    expect(audit?.companyId).toBe(companyA.session.user.company.id);
  });

  it('is refused without the company permission and with an empty name', async () => {
    const employee = await addPerson(testApp, companyA, 'employee');
    await add(employee, { nameAr: 'المالية', nameEn: 'Finance' }).expect(403);
    await add(adminOf(companyA), { nameAr: '  ', nameEn: 'Finance' }).expect(400);
  });
});
