// Departments on a real database: Company settings lists, adds, renames and deletes them (co.set only, own company
// only, names unique), a department people belong to is deleted only on purpose, and a person may have no department:
// added that way, found by the "No department" filter in the employee list, team attendance and reports.
import type {
  AttendanceReport,
  DepartmentRow,
  DepartmentSummary,
  EmployeeFormOptions,
  EmployeeInput,
  EmployeeList,
  EmployeeRow,
  TeamAttendance,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addPerson,
  adminOf,
  createTestApp,
  signUpCompany,
  uniqueEmail,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;

beforeAll(async () => {
  testApp = await createTestApp();
  companyA = await signUpCompany(testApp, { companyName: 'Departments A' });
  companyB = await signUpCompany(testApp, { companyName: 'Departments B' });
});
afterAll(async () => {
  await testApp.close();
});

const auth = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const list = async (who: SignedInPerson) =>
  (await testApp.http.get('/api/departments').set(auth(who)).expect(200)).body as DepartmentRow[];
const add = (who: SignedInPerson, body: object) =>
  testApp.http.post('/api/departments').set(auth(who)).send(body);
const rename = (who: SignedInPerson, id: string, body: object) =>
  testApp.http.patch(`/api/departments/${id}`).set(auth(who)).send(body);
const remove = (who: SignedInPerson, id: string, query = '') =>
  testApp.http.delete(`/api/departments/${id}${query}`).set(auth(who));

async function formOptions(who: SignedInPerson): Promise<EmployeeFormOptions> {
  const response = await testApp.http.get('/api/employees/form-options').set(auth(who)).expect(200);
  return response.body as EmployeeFormOptions;
}

async function addEmployee(who: SignedInPerson, departmentId: string | null): Promise<EmployeeRow> {
  const options = await formOptions(who);
  const body: EmployeeInput = {
    nameAr: 'منى إبراهيم',
    nameEn: 'Mona Ibrahim',
    email: uniqueEmail('mona'),
    phone: '',
    departmentId,
    roleId: options.roles.find((role) => role.key === 'employee')?.id ?? '',
    joinedOn: '2026-01-01',
    active: true,
    locale: 'en',
  };
  const response = await testApp.http.post('/api/employees').set(auth(who)).send(body).expect(201);
  return response.body as EmployeeRow;
}

describe('managing departments', () => {
  it('lists the company’s own departments with how many people belong to each', async () => {
    const admin = adminOf(companyA);
    const created = (await add(admin, { nameAr: 'الجودة', nameEn: 'Quality' }).expect(201))
      .body as DepartmentSummary;
    await addEmployee(admin, created.id);
    const rows = await list(admin);
    expect(rows.find((row) => row.id === created.id)).toEqual({ ...created, employees: 1 });
    expect((await list(adminOf(companyB))).map((row) => row.id)).not.toContain(created.id);
  });

  it('renames, keeps names unique in either language, and audits the change', async () => {
    const admin = adminOf(companyA);
    const created = (await add(admin, { nameAr: 'المشتريات', nameEn: 'Purchasing' }).expect(201))
      .body as DepartmentSummary;
    await add(admin, { nameAr: 'مشتريات أخرى', nameEn: 'purchasing' }).expect(
      409,
      /DEPARTMENT_NAME_TAKEN/,
    );
    const renamed = await rename(admin, created.id, { nameAr: 'التوريد', nameEn: '' }).expect(200);
    expect((renamed.body as DepartmentSummary).name).toEqual({ ar: 'التوريد', en: 'التوريد' });
    // Its own name again is not a clash; another department's is.
    await rename(admin, created.id, { nameAr: 'التوريد', nameEn: 'Supply' }).expect(200);
    await rename(admin, created.id, { nameAr: 'الجودة', nameEn: 'x' }).expect(409);
    const audit = await testApp.prisma.auditLog.findFirst({
      where: { entityId: created.id, action: 'department.renamed' },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit?.before).toEqual({ nameAr: 'المشتريات', nameEn: 'Purchasing' });
  });

  it('deletes a department people belong to only with unassign, leaving them without one', async () => {
    const admin = adminOf(companyA);
    const created = (await add(admin, { nameAr: 'المخازن', nameEn: 'Stores' }).expect(201))
      .body as DepartmentSummary;
    const person = await addEmployee(admin, created.id);
    await remove(admin, created.id).expect(409, /DEPARTMENT_IN_USE/);
    expect((await list(admin)).map((row) => row.id)).toContain(created.id);
    await remove(admin, created.id, '?unassign=true').expect(204);
    expect((await list(admin)).map((row) => row.id)).not.toContain(created.id);
    const stored = await testApp.prisma.user.findUniqueOrThrow({ where: { id: person.id } });
    expect(stored.departmentId).toBeNull();
    const audit = await testApp.prisma.auditLog.findFirst({
      where: { entityId: created.id, action: 'department.deleted' },
    });
    expect(audit?.before).toMatchObject({ nameEn: 'Stores', employees: 1 });
  });

  it('deletes an empty department at once', async () => {
    const admin = adminOf(companyA);
    const created = (await add(admin, { nameAr: 'فارغ', nameEn: 'Empty' }).expect(201))
      .body as DepartmentSummary;
    await remove(admin, created.id).expect(204);
  });

  it('never reaches another company’s department, and is closed to people without co.set', async () => {
    const theirs = (await add(adminOf(companyB), { nameAr: 'قسمهم', nameEn: 'Theirs' }).expect(201))
      .body as DepartmentSummary;
    const admin = adminOf(companyA);
    await rename(admin, theirs.id, { nameAr: 'مسروق', nameEn: 'Taken' }).expect(404);
    await remove(admin, theirs.id, '?unassign=true').expect(404);
    await remove(admin, 'not-an-id').expect(400);
    const stillThere = await list(adminOf(companyB));
    expect(stillThere.find((row) => row.id === theirs.id)?.name.en).toBe('Theirs');

    const employee = await addPerson(testApp, companyA, 'employee');
    await testApp.http.get('/api/departments').set(auth(employee)).expect(403);
    await rename(employee, theirs.id, { nameAr: 'x', nameEn: '' }).expect(403);
    await remove(employee, theirs.id).expect(403);
  });
});

describe('people without a department', () => {
  it('can be added in a company that has no departments at all, and invited', async () => {
    const company = await signUpCompany(testApp, { companyName: 'No departments' });
    const admin = adminOf(company);
    for (const row of await list(admin)) await remove(admin, row.id, '?unassign=true').expect(204);
    expect((await formOptions(admin)).departments).toEqual([]);
    const person = await addEmployee(admin, null);
    expect(person.department).toBeNull();
    expect(person.status).toBe('invited');
  });

  it('can be taken out of a department and found by the "No department" filter', async () => {
    const admin = adminOf(companyA);
    const options = await formOptions(admin);
    const placed = await addEmployee(admin, options.departments[0]?.id ?? null);
    const loose = await addEmployee(admin, null);
    const employees = async (query: string) =>
      (
        (await testApp.http.get(`/api/employees?${query}`).set(auth(admin)).expect(200))
          .body as EmployeeList
      ).items.map((row) => row.id);
    const none = await employees('departmentId=none');
    expect(none).toContain(loose.id);
    expect(none).not.toContain(placed.id);
    await testApp.http.get('/api/employees?departmentId=nothing').set(auth(admin)).expect(400);

    const team = (
      await testApp.http.get('/api/attendance/team?departmentId=none').set(auth(admin)).expect(200)
    ).body as TeamAttendance;
    expect(team.items.every((row) => row.employee.department === null)).toBe(true);

    const report = (
      await testApp.http
        .get('/api/reports/attendance?range=30&departmentId=none')
        .set(auth(admin))
        .expect(200)
    ).body as AttendanceReport;
    expect(report).toMatchObject({ department: null, withoutDepartment: true });
  });
});
