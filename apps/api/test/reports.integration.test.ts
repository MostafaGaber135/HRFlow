// Reports and the dashboard summary on a real database with a pinned clock: figures, filters, tenancy, the two
// permissions, and files that really are a PDF and a workbook.
import type { AttendanceReport, AttendanceSummary } from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  addPerson,
  adminOf,
  backdateCompany,
  createTestApp,
  setRolePermissions,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const PATH = '/api/reports/attendance';
/** Monday 14 Dec 2026, 08:52 in Cairo: the working day is not over, so Sunday is the last finished one. */
const MONDAY_MORNING = new Date('2026-12-14T06:52:10Z');
const MONDAY_EVENING = new Date('2026-12-14T15:30:00Z');
const HIRED = new Date('2026-12-13T00:00:00Z');

let testApp: TestApp;
let company: SignedInCompany;
let other: SignedInCompany;
let manager: SignedInPerson;
let employee: SignedInPerson;
let departmentId: string;

const get = (who: SignedInPerson, path: string) =>
  testApp.http.get(path).set('Authorization', `Bearer ${who.token}`);
const report = async (query = '') =>
  (await get(adminOf(company), `${PATH}?range=7${query}`).expect(200)).body as AttendanceReport;

async function attend(person: SignedInPerson, day: string, status: 'present' | 'late') {
  await testApp.prisma.attendance.create({
    data: {
      companyId: company.session.user.company.id,
      userId: person.id,
      workDate: new Date(`${day}T00:00:00Z`),
      status,
      checkInAt: new Date(`${day}T07:00:00Z`),
      checkOutAt: new Date(`${day}T14:30:00Z`),
    },
  });
}

beforeAll(async () => {
  testApp = await createTestApp();
  vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(MONDAY_MORNING);
  company = await signUpCompany(testApp, { companyName: 'Reports A' });
  other = await signUpCompany(testApp, { companyName: 'Reports B' });
  manager = await addPerson(testApp, company, 'manager');
  employee = await addPerson(testApp, company, 'employee');
  const companyId = company.session.user.company.id;
  const department = await testApp.prisma.department.findFirstOrThrow({
    where: { companyId, code: 'it' },
  });
  departmentId = department.id;
  await testApp.prisma.user.updateMany({ where: { companyId }, data: { joinedOn: HIRED } });
  await backdateCompany(testApp, company);
  await testApp.prisma.user.update({ where: { id: employee.id }, data: { departmentId } });
  await attend(employee, '2026-12-13', 'late');
  await attend(manager, '2026-12-13', 'present');
  await attend(manager, '2026-12-14', 'present');
});

afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('attendance report', () => {
  it('counts finished working days for people already hired', async () => {
    expect(await report()).toMatchObject({
      from: '2026-12-08',
      to: '2026-12-14',
      department: null,
      attendanceRate: 66.7,
      absenceRate: 33.3,
      lateArrivals: 1,
      averageDailyHours: 7.5,
      trend: [{ date: '2026-12-13', rate: 66.7 }],
    });
  });

  it('adds today once the working day is over', async () => {
    vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValueOnce(MONDAY_EVENING);
    expect((await report()).trend.map((point) => point.date)).toEqual(['2026-12-13', '2026-12-14']);
  });

  it("filters by a department of the company, and knows no other company's", async () => {
    const filtered = await report(`&departmentId=${departmentId}`);
    expect(filtered).toMatchObject({ attendanceRate: 100, lateArrivals: 1 });
    expect(filtered.lateByDepartment).toMatchObject([
      { department: { id: departmentId }, count: 1 },
    ]);
    await get(adminOf(other), `${PATH}?departmentId=${departmentId}`).expect(404);
    const foreign = (await get(adminOf(other), PATH).expect(200)).body as AttendanceReport;
    expect(foreign.lateArrivals).toBe(0);
  });

  it('9d-B6 sums up each department, and for a manager only their direct reports', async () => {
    const everyone = await report();
    expect(everyone.departmentSummary).toEqual([
      expect.objectContaining({
        department: expect.objectContaining({ id: departmentId }) as object,
        people: 1,
        attendanceRate: 100,
        lateArrivals: 1,
        leaveDays: 0,
      }),
      { department: null, people: 2, attendanceRate: 50, lateArrivals: 0, leaveDays: 0 },
    ]);
    const managerId = { managerId: manager.id };
    await testApp.prisma.user.update({ where: { id: employee.id }, data: managerId });
    const team = (await get(manager, `${PATH}?range=7`).expect(200)).body as AttendanceReport;
    expect(team.departmentSummary.map((row) => [row.department?.id, row.people])).toEqual([
      [departmentId, 1],
    ]);
    await testApp.prisma.user.update({ where: { id: employee.id }, data: { managerId: null } });
  });

  it('refuses unknown ranges and people without rp.view', async () => {
    await get(adminOf(company), `${PATH}?range=365`).expect(400);
    await get(employee, PATH).expect(403);
  });
});

describe('export', () => {
  const download = (who: SignedInPerson, format: string, locale: string) =>
    get(who, `${PATH}/export?format=${format}&locale=${locale}&range=7`).responseType('blob');

  it.each([
    ['pdf', 'ar', '%PDF-'],
    ['pdf', 'en', '%PDF-'],
    ['xlsx', 'ar', 'PK'],
    ['xlsx', 'en', 'PK'],
  ])('streams a real %s file in %s', async (format, locale, signature) => {
    const response = await download(manager, format, locale).expect(200);
    const content = response.body as Buffer;
    expect(content.subarray(0, signature.length).toString('latin1')).toBe(signature);
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="attendance-report-2026-12-08-2026-12-14.${format}"`,
    );
    const exported = await testApp.prisma.auditLog.count({
      where: { actorId: manager.id, action: 'report.exported' },
    });
    expect(exported).toBeGreaterThan(0);
  });

  it('needs rp.export on top of rp.view', async () => {
    await setRolePermissions(testApp, company, 'manager', ['rp.view']);
    await get(manager, PATH).expect(200);
    await download(manager, 'pdf', 'en').expect(403);
  });
});

describe('dashboard summary', () => {
  it("counts today for the caller's own team, or the whole company with att.edit", async () => {
    const summary = (await get(adminOf(company), '/api/attendance/summary').expect(200))
      .body as AttendanceSummary;
    expect(summary).toMatchObject({
      date: '2026-12-14',
      scope: 'company',
      total: 3,
      counts: { present: 1, absent: 0, late: 0, leave: 0 },
    });
    await setRolePermissions(testApp, company, 'manager', ['att.team']);
    const team = (await get(manager, '/api/attendance/summary').expect(200))
      .body as AttendanceSummary;
    expect(team).toMatchObject({ scope: 'team', total: 0 });
    await get(employee, '/api/attendance/summary').expect(403);
  });
});
