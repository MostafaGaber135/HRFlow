// The Law 14 of 2025 additions on a real database (pending legal review): the sensitive details behind the leave
// rules (pp.sens), HR's view of the annual-leave account and its manual adjustments (lv.pol), and that both are
// closed to other people, other companies and to the person themselves.
import type { EmployeeSensitive, LeaveAccountView, LeaveOverview } from '@hrflow/shared';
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

const MONDAY = new Date('2026-12-14T06:52:10Z');
const NONE: EmployeeSensitive = {
  birthDate: null,
  gender: null,
  disability: null,
  hardship: null,
  priorServiceMonths: null,
};

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;

const as = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const readSensitive = (who: SignedInPerson, id: string) =>
  testApp.http.get(`/api/employees/${id}/sensitive`).set(as(who));
const saveSensitive = (who: SignedInPerson, id: string, body: object) =>
  testApp.http.put(`/api/employees/${id}/sensitive`).set(as(who)).send(body);
const readAccount = (who: SignedInPerson, id: string) =>
  testApp.http.get(`/api/employees/${id}/leave-account`).set(as(who));
const adjust = (who: SignedInPerson, id: string, body: object) =>
  testApp.http.post(`/api/employees/${id}/leave-account/adjustments`).set(as(who)).send(body);
const annualOf = async (who: SignedInPerson) =>
  (
    (await testApp.http.get('/api/leave/overview').set(as(who)).expect(200)).body as LeaveOverview
  ).balances.find((row) => row.type === 'annual');

beforeAll(async () => {
  testApp = await createTestApp();
  vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(MONDAY);
  companyA = await signUpCompany(testApp, { companyName: 'Law A' });
  companyB = await signUpCompany(testApp, { companyName: 'Law B' });
});

afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('sensitive details', () => {
  it('start unknown, are saved for the leave rules, and audited by field name only', async () => {
    const admin = adminOf(companyA);
    const person = await addPerson(testApp, companyA, 'employee');
    expect((await readSensitive(admin, person.id).expect(200)).body).toEqual(NONE);
    const next = { ...NONE, birthDate: '1970-05-01', gender: 'female' };
    expect((await saveSensitive(admin, person.id, next).expect(200)).body).toEqual(next);
    const audit = await testApp.prisma.auditLog.findMany({
      where: { entityId: person.id, action: 'employee.sensitive_updated' },
    });
    expect(audit.map((row) => row.after)).toEqual([{ changed: ['birthDate', 'gender'] }]);
    expect(JSON.stringify(audit)).not.toContain('1970');
    // Over fifty: 30 days instead of the first year's 15 (Art. 124).
    expect(await annualOf(person)).toMatchObject({ totalDays: 30, remainingDays: 30 });
  });

  it.each([
    ['service with earlier employers', { priorServiceMonths: 120 }, 30],
    ['a disability', { disability: true }, 45],
    ['hazardous or remote work', { hardship: true }, 22],
  ])('give the entitlement its tier for %s', async (_label, change, days) => {
    const person = await addPerson(testApp, companyA, 'employee');
    await saveSensitive(adminOf(companyA), person.id, { ...NONE, ...change }).expect(200);
    expect(await annualOf(person)).toMatchObject({ totalDays: days });
  });

  it('are closed without pp.sens, to the person themselves, and to another company', async () => {
    const admin = adminOf(companyA);
    const person = await addPerson(testApp, companyA, 'employee');
    const viewer = await addPerson(testApp, companyA, 'manager');
    await setRolePermissions(testApp, companyA, 'manager', ['pp.view', 'pp.edit', 'lv.pol']);
    await readSensitive(viewer, person.id).expect(403);
    await saveSensitive(viewer, person.id, NONE).expect(403);
    await readSensitive(person, person.id).expect(403);
    await saveSensitive(admin, admin.id, { ...NONE, disability: true }).expect(403);
    const foreign = adminOf(companyB);
    await readSensitive(foreign, person.id).expect(404);
    await saveSensitive(foreign, person.id, { ...NONE, disability: true }).expect(404);
    expect((await readSensitive(admin, person.id)).body).toEqual(NONE);
  });

  it('refuse values that make no sense', async () => {
    const person = await addPerson(testApp, companyA, 'employee');
    for (const change of [
      { birthDate: '1900-01-01' },
      { gender: 'other' },
      { priorServiceMonths: -1 },
      { priorServiceMonths: 601 },
    ])
      await saveSensitive(adminOf(companyA), person.id, { ...NONE, ...change }).expect(400);
    await saveSensitive(adminOf(companyA), person.id, { birthDate: null }).expect(400);
  });
});

describe('the leave account', () => {
  it('shows each leave year and takes an adjustment with its reason, audited', async () => {
    const admin = adminOf(companyA);
    const person = await addPerson(testApp, companyA, 'employee');
    const before = (await readAccount(admin, person.id).expect(200)).body as LeaveAccountView;
    expect(before).toMatchObject({
      currentYear: 2026,
      available: 15,
      toSettle: 0,
      adjustments: [],
    });
    expect(before.years).toEqual([
      expect.objectContaining({ year: 2026, entitlementDays: 15, tier: 'firstYear', leftDays: 15 }),
    ]);
    const input = { year: 2026, days: 3, reason: 'Days owed from the old system' };
    const after = (await adjust(admin, person.id, input).expect(201)).body as LeaveAccountView;
    expect(after.available).toBe(18);
    expect(after.adjustments).toMatchObject([{ ...input, by: { id: admin.id } }]);
    expect(await annualOf(person)).toMatchObject({ remainingDays: 18 });
    const audit = await testApp.prisma.auditLog.findFirst({
      where: { entityId: person.id, action: 'leave.balance_adjusted' },
    });
    expect(audit?.after).toMatchObject(input);
  });

  it.each([
    ['zero days', { year: 2026, days: 0, reason: 'Nothing' }],
    ['no reason', { year: 2026, days: 2, reason: '  ' }],
    ['a year before the account', { year: 2025, days: 2, reason: 'Old year' }],
    ['a year too far ahead', { year: 2028, days: 2, reason: 'Far year' }],
  ])('refuses an adjustment with %s', async (_label, body) => {
    const person = await addPerson(testApp, companyA, 'employee');
    const refused = await adjust(adminOf(companyA), person.id, body).expect(400);
    expect(refused.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(await testApp.prisma.leaveAdjustment.count({ where: { userId: person.id } })).toBe(0);
  });

  it('is closed without lv.pol, to the person themselves, and to another company', async () => {
    const admin = adminOf(companyA);
    const person = await addPerson(testApp, companyA, 'employee');
    const body = { year: 2026, days: 5, reason: 'Bonus days' };
    await readAccount(person, person.id).expect(403);
    await adjust(person, person.id, body).expect(403);
    await adjust(admin, admin.id, body).expect(403);
    await readAccount(adminOf(companyB), person.id).expect(404);
    await adjust(adminOf(companyB), person.id, body).expect(404);
    expect(await testApp.prisma.leaveAdjustment.count({ where: { userId: person.id } })).toBe(0);
  });
});
