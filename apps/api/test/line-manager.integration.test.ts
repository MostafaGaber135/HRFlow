// The line manager and what a manager sees: BUG-C7 (the field and its rules), BUG-D2 (team attendance), BUG-F3
// (GET /employees) and BUG-E5 (approvals and reports), each on every route that returns people or their figures.
import type {
  AttendanceReport,
  AttendanceSummary,
  EmployeeFormOptions,
  EmployeeInput,
  EmployeeList,
  EmployeeRow,
  LeaveBalanceReport,
  Profile,
  TeamAttendance,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

const PHONE = '+20 110 000 0010';
let testApp: TestApp;
let company: SignedInCompany;
let other: SignedInCompany;
let admin: SignedInPerson;
let manager: SignedInPerson;
let report: SignedInPerson;
let stranger: SignedInPerson;

const get = async <Body>(who: SignedInPerson, path: string): Promise<Body> =>
  (await testApp.http.get(`/api${path}`).set('Authorization', `Bearer ${who.token}`).expect(200))
    .body as Body;
const rowOf = async (id: string) => {
  const found = (await get<EmployeeList>(admin, '/employees')).items.find((row) => row.id === id);
  if (!found) throw new Error('Not listed');
  return found;
};

/** The edit form as it opens, with `managerId` changed. */
async function setManager(id: string, managerId: string | null) {
  const row = await rowOf(id);
  const input: EmployeeInput = {
    ...{ nameAr: row.name.ar, nameEn: row.name.en, email: row.email ?? '', phone: PHONE },
    ...{ departmentId: null, roleId: row.role.id, joinedOn: row.joinedOn, active: true },
    managerId,
  };
  return testApp.http
    .patch(`/api/employees/${id}`)
    .set('Authorization', `Bearer ${admin.token}`)
    .send(input);
}

const refused = { status: 400, body: { fields: { managerId: 'invalid' } } };

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp, { companyName: 'Line A' });
  other = await signUpCompany(testApp, { companyName: 'Line B' });
  admin = adminOf(company);
  manager = await addPerson(testApp, company, 'manager');
  report = await addPerson(testApp, company, 'employee');
  stranger = await addPerson(testApp, company, 'employee');
});
afterAll(async () => {
  await testApp.close();
});

describe('BUG-C7 choosing a line manager', () => {
  it('BUG-C7 saves it, shows it on the profile and names the change in the activity log', async () => {
    const saved = await setManager(report.id, manager.id);
    expect(saved.status).toBe(200);
    expect((saved.body as EmployeeRow).manager?.id).toBe(manager.id);
    expect((await get<Profile>(report, '/me')).employment.manager).not.toBeNull();
    const audit = await get<{ items: { action: string; changed: string[] }[] }>(
      admin,
      '/audit?action=employee.updated',
    );
    expect(audit.items[0]?.changed).toContain('manager');
  });

  it('BUG-C7 refuses yourself, a circle, somebody inactive or invited, and another company', async () => {
    expect(await setManager(manager.id, manager.id)).toMatchObject(refused);
    expect(await setManager(manager.id, report.id)).toMatchObject(refused);
    expect(await setManager(report.id, adminOf(other).id)).toMatchObject(refused);
    const { id } = await addPerson(testApp, company, 'manager');
    await testApp.prisma.user.update({ where: { id }, data: { awaitingPassword: true } });
    expect(await setManager(report.id, id)).toMatchObject(refused);
    await testApp.prisma.user.update({
      where: { id },
      data: { awaitingPassword: false, status: 'inactive' },
    });
    expect(await setManager(report.id, id)).toMatchObject(refused);
    expect((await rowOf(report.id)).manager?.id).toBe(manager.id);
  });

  it('BUG-C7 two edits at once cannot close a circle', async () => {
    const [one, two] = [
      await addPerson(testApp, company, 'manager'),
      await addPerson(testApp, company, 'manager'),
    ];
    const answers = await Promise.all([setManager(one.id, two.id), setManager(two.id, one.id)]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 400]);
  });

  it('BUG-C7 keeps a manager who left until another is chosen, and can be cleared', async () => {
    const former = await addPerson(testApp, company, 'manager');
    expect((await setManager(stranger.id, former.id)).status).toBe(200);
    await testApp.prisma.user.update({ where: { id: former.id }, data: { status: 'inactive' } });
    expect((await setManager(stranger.id, former.id)).status).toBe(200);
    const cleared = await setManager(stranger.id, null);
    expect((cleared.body as EmployeeRow).manager).toBeNull();
  });
});

describe('BUG-F3 a manager sees only direct reports in GET /employees', () => {
  it('BUG-F3 without addresses or numbers, also when searching by address', async () => {
    const list = await get<EmployeeList>(manager, '/employees');
    expect(list).toMatchObject({ total: 1, companyTotal: 1 });
    expect(list.items).toMatchObject([
      { id: report.id, email: null, phone: null, employeeNumber: null },
    ]);
    const { email } = await rowOf(report.id);
    const found = await get<EmployeeList>(
      manager,
      `/employees?q=${encodeURIComponent(email ?? '')}`,
    );
    expect(found.items).toEqual([]);
    const options = await get<EmployeeFormOptions>(manager, '/employees/form-options');
    expect(options.managers).toEqual([]);
  });

  it('BUG-F3 an admin still sees everyone with both', async () => {
    const list = await get<EmployeeList>(admin, '/employees');
    expect(list.items.length).toBeGreaterThan(3);
    const row = list.items.find(({ id }) => id === report.id);
    expect(row?.phone).not.toBeNull();
    expect(row?.employeeNumber).toMatch(/^EMP-\d{4,}$/);
    const options = await get<EmployeeFormOptions>(admin, '/employees/form-options');
    expect(options.managers.map(({ id }) => id)).toContain(manager.id);
  });
});

describe('BUG-D2 and BUG-E5 the same people on every route', () => {
  it('BUG-D2 lists the direct reports, not the manager, in team attendance and the dashboard', async () => {
    const team = await get<TeamAttendance>(manager, '/attendance/team');
    expect(team).toMatchObject({ scope: 'team', people: 1 });
    expect(team.items.map((row) => row.employee.id)).toEqual([report.id]);
    const summary = await get<AttendanceSummary>(manager, '/attendance/summary');
    expect(summary).toMatchObject({ scope: 'team', total: 1 });
  });

  it('BUG-E5 counts only direct reports in both reports, and everyone for an admin', async () => {
    const attendance = await get<AttendanceReport>(manager, '/reports/attendance');
    expect(attendance).toMatchObject({ scope: 'team', people: 1 });
    const balances = await get<LeaveBalanceReport>(manager, '/reports/leave-balances');
    expect(balances.scope).toBe('team');
    expect(balances.rows.map((row) => row.employee.id)).toEqual([report.id]);
    const everyone = await get<AttendanceReport>(admin, '/reports/attendance');
    expect(everyone.scope).toBe('company');
    expect(everyone.people).toBeGreaterThan(3);
  });

  it('BUG-E5 somebody with only rp.view and no reports gets an empty scope, not the company', async () => {
    await setRolePermissions(testApp, company, 'employee', ['att.self', 'rp.view']);
    const attendance = await get<AttendanceReport>(stranger, '/reports/attendance');
    expect(attendance).toMatchObject({ scope: 'team', people: 0, attendanceRate: null });
  });
});
