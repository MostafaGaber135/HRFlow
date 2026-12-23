// Employees API on a real database: who may read and change employees, no escalation through pp.edit,
// no reaching another company's people (IDOR), no locking yourself out, and deactivation signs a person out.
import type {
  EmployeeFormOptions,
  EmployeeInput,
  EmployeeList,
  EmployeeRow,
  Profile,
  RoleSummary,
  SessionUser,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  setRolePermissions,
  signInAs,
  signUpCompany,
  uniqueEmail,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;
let optionsA: EmployeeFormOptions;

const bearer = (token: string) => `Bearer ${token}`;
const adminOf = (company: SignedInCompany) => company.session.accessToken;

async function formOptions(company: SignedInCompany): Promise<EmployeeFormOptions> {
  const response = await testApp.http
    .get('/api/employees/form-options')
    .set('Authorization', bearer(adminOf(company)))
    .expect(200);
  return response.body as EmployeeFormOptions;
}

function roleId(options: EmployeeFormOptions, key: 'employee' | 'manager' | 'admin'): string {
  const role = options.roles.find((candidate) => candidate.key === key);
  if (!role) throw new Error(`No ${key} role`);
  return role.id;
}

function input(
  options: EmployeeFormOptions,
  overrides: Partial<EmployeeInput> = {},
): EmployeeInput {
  return {
    nameAr: 'منى إبراهيم',
    nameEn: 'Mona Ibrahim',
    email: uniqueEmail('mona'),
    phone: '+20 110 000 0010',
    departmentId: options.departments[0]?.id ?? '',
    roleId: roleId(options, 'employee'),
    joinedOn: '2026-12-14',
    active: true,
    ...overrides,
  };
}

function addEmployee(token: string, body: EmployeeInput) {
  return testApp.http.post('/api/employees').set('Authorization', bearer(token)).send(body);
}

async function meOf(token: string): Promise<SessionUser> {
  const response = await testApp.http
    .get('/api/auth/me')
    .set('Authorization', bearer(token))
    .expect(200);
  return response.body as SessionUser;
}

beforeAll(async () => {
  testApp = await createTestApp();
  companyA = await signUpCompany(testApp, { companyName: 'Employees A' });
  companyB = await signUpCompany(testApp, { companyName: 'Employees B' });
  optionsA = await formOptions(companyA);
});

afterAll(async () => {
  await testApp.close();
});

describe('reading employees', () => {
  it('gives a new company the design’s six departments and three roles', () => {
    expect(optionsA.departments.map((department) => department.name.en)).toEqual([
      'IT',
      'Sales',
      'Customer Service',
      'Operations',
      'Human Resources',
      'Finance',
    ]);
    expect(optionsA.roles.map((role) => role.key)).toEqual(['employee', 'manager', 'admin']);
  });

  it('lists only the caller’s company, filters, and never returns secrets', async () => {
    await addEmployee(
      adminOf(companyB),
      input(await formOptions(companyB), { nameEn: 'Hidden Person' }),
    ).expect(201);
    await addEmployee(
      adminOf(companyA),
      input(optionsA, { nameEn: 'Karim Abdallah', active: false }),
    ).expect(201);
    const all = await testApp.http
      .get('/api/employees')
      .set('Authorization', bearer(adminOf(companyA)))
      .expect(200);
    const list = all.body as EmployeeList;
    expect(list.items.map((row) => row.name.en)).not.toContain('Hidden Person');
    expect(JSON.stringify(list)).not.toMatch(/passwordHash|argon2/);
    const inactive = await testApp.http
      .get('/api/employees')
      .query({ status: 'inactive', q: 'karim', role: 'all' })
      .set('Authorization', bearer(adminOf(companyA)))
      .expect(200);
    expect((inactive.body as EmployeeList).items.map((row) => row.name.en)).toEqual([
      'Karim Abdallah',
    ]);
    expect((inactive.body as EmployeeList).companyTotal).toBe(list.companyTotal);
  });

  it('needs pp.view: employees get 403, managers may read but not change', async () => {
    const employee = await signInAs(testApp, companyA, 'employee');
    await testApp.http.get('/api/employees').set('Authorization', bearer(employee)).expect(403);
    const manager = await signInAs(testApp, companyA, 'manager');
    await testApp.http.get('/api/employees').set('Authorization', bearer(manager)).expect(200);
    await addEmployee(manager, input(optionsA)).expect(403);
  });
});

describe('adding and editing', () => {
  it('adds an employee, audits it, and refuses a taken email', async () => {
    const body = input(optionsA, { nameEn: '' });
    const created = await addEmployee(adminOf(companyA), body).expect(201);
    const row = created.body as EmployeeRow;
    expect(row).toMatchObject({
      name: { ar: body.nameAr, en: body.nameAr },
      status: 'invited',
      joinedOn: '2026-12-14',
      phone: '+201100000010',
    });
    await addEmployee(adminOf(companyA), {
      ...body,
      email: uniqueEmail('p'),
      phone: '01100000010',
    }).expect(400);
    const audit = await testApp.prisma.auditLog.findFirstOrThrow({
      where: { entityId: row.id, action: 'employee.created' },
    });
    expect(JSON.stringify(audit.after)).not.toContain('password');
    const taken = await addEmployee(adminOf(companyA), {
      ...body,
      email: body.email.toUpperCase(),
    }).expect(409);
    expect(taken.body).toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('refuses another company’s department or role ids', async () => {
    const optionsB = await formOptions(companyB);
    const foreignDepartment = await addEmployee(
      adminOf(companyA),
      input(optionsA, { departmentId: optionsB.departments[0]?.id ?? '' }),
    ).expect(400);
    expect(foreignDepartment.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      fields: { departmentId: 'invalid' },
    });
    await addEmployee(
      adminOf(companyA),
      input(optionsA, { roleId: roleId(optionsB, 'admin') }),
    ).expect(400);
  });

  it('never lets pp.edit hand out or touch a role with more access than the caller', async () => {
    const roles = (
      await testApp.http
        .get('/api/roles')
        .set('Authorization', bearer(adminOf(companyA)))
        .expect(200)
    ).body as RoleSummary[];
    const manager = roles.find((role) => role.key === 'manager');
    if (!manager) throw new Error('No manager role');
    await testApp.http
      .put('/api/roles/permissions')
      .set('Authorization', bearer(adminOf(companyA)))
      .send({ roles: [{ roleId: manager.id, permissions: [...manager.permissions, 'pp.edit'] }] })
      .expect(200);
    const editor = await signInAs(testApp, companyA, 'manager');
    await addEmployee(editor, input(optionsA)).expect(201);
    await addEmployee(editor, input(optionsA, { roleId: roleId(optionsA, 'admin') })).expect(403);
    const adminId = companyA.session.user.id;
    await testApp.http
      .post(`/api/employees/${adminId}/deactivate`)
      .set('Authorization', bearer(editor))
      .expect(403);
    await testApp.http
      .put('/api/roles/permissions')
      .set('Authorization', bearer(adminOf(companyA)))
      .send({ roles: [{ roleId: manager.id, permissions: manager.permissions }] })
      .expect(200);
  });

  it('cannot read or change another company’s employee by id (IDOR)', async () => {
    const foreign = companyB.session.user.id;
    await testApp.http
      .patch(`/api/employees/${foreign}`)
      .set('Authorization', bearer(adminOf(companyA)))
      .send(input(optionsA))
      .expect(404);
    await testApp.http
      .post(`/api/employees/${foreign}/deactivate`)
      .set('Authorization', bearer(adminOf(companyA)))
      .expect(404);
    const stillActive = await testApp.prisma.user.findUniqueOrThrow({ where: { id: foreign } });
    expect(stillActive.status).toBe('active');
    await testApp.http
      .patch('/api/employees/not-a-uuid')
      .set('Authorization', bearer(adminOf(companyA)))
      .send(input(optionsA))
      .expect(400);
  });

  it('stops an admin from removing their own access', async () => {
    const self = companyA.session.user;
    const own = await testApp.http
      .post(`/api/employees/${self.id}/deactivate`)
      .set('Authorization', bearer(adminOf(companyA)))
      .expect(409);
    expect(own.body).toMatchObject({ code: 'CANNOT_CHANGE_SELF' });
    await testApp.http
      .patch(`/api/employees/${self.id}`)
      .set('Authorization', bearer(adminOf(companyA)))
      .send(input(optionsA, { email: companyA.email, roleId: roleId(optionsA, 'employee') }))
      .expect(409);
  });
});

describe('9d-B0 your own address in the employee form', () => {
  it.each(['owner', 'admin'] as const)('9d-B0 is refused for the %s', async (who) => {
    const token = who === 'owner' ? adminOf(companyA) : await signInAs(testApp, companyA, 'admin');
    const self = await testApp.prisma.user.findUniqueOrThrow({
      where: { id: (await meOf(token)).id },
    });
    const save = (email: string) =>
      testApp.http
        .patch(`/api/employees/${self.id}`)
        .set('Authorization', bearer(token))
        .send(input(optionsA, { email, roleId: roleId(optionsA, 'admin') }));
    const refused = await save(uniqueEmail('own')).expect(409);
    expect(refused.body).toMatchObject({ code: 'OWN_EMAIL_LOCKED' });
    const kept = await testApp.prisma.user.findUniqueOrThrow({ where: { id: self.id } });
    expect(kept).toMatchObject({ email: self.email, nameEn: self.nameEn });
    // The other details of your own record still save.
    await save(self.email).expect(200);
  });

  it('9d-B0 also for a role that was given pp.edit', async () => {
    const company = await signUpCompany(testApp);
    await setRolePermissions(testApp, company, 'manager', ['pp.view', 'pp.edit', 'att.self']);
    const token = await signInAs(testApp, company, 'manager');
    const options = await formOptions(company);
    const refused = await testApp.http
      .patch(`/api/employees/${(await meOf(token)).id}`)
      .set('Authorization', bearer(token))
      .send(
        input(options, {
          roleId: roleId(options, 'manager'),
          departmentId: null,
          email: uniqueEmail('own'),
        }),
      )
      .expect(409);
    expect(refused.body).toMatchObject({ code: 'OWN_EMAIL_LOCKED' });
  });
});

describe('deactivation', () => {
  it('signs the person out at once and lets them back after activation', async () => {
    const token = await signInAs(testApp, companyA, 'employee');
    const person = await meOf(token);
    const off = await testApp.http
      .post(`/api/employees/${person.id}/deactivate`)
      .set('Authorization', bearer(adminOf(companyA)))
      .expect(200);
    expect((off.body as EmployeeRow).status).toBe('inactive');
    await testApp.http.get('/api/auth/me').set('Authorization', bearer(token)).expect(401);
    const tokens = await testApp.prisma.refreshToken.findMany({ where: { userId: person.id } });
    expect(tokens.every((stored) => stored.revokedAt !== null)).toBe(true);
    await testApp.http
      .post(`/api/employees/${person.id}/activate`)
      .set('Authorization', bearer(adminOf(companyA)))
      .expect(200);
    const audit = await testApp.prisma.auditLog.findMany({
      where: { entityId: person.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(audit.map((entry) => entry.action)).toEqual([
      'employee.deactivated',
      'employee.activated',
    ]);
  });
});

describe('employee numbers', () => {
  const numbersOf = async (company: SignedInCompany) => {
    const users = await testApp.prisma.user.findMany({
      where: { companyId: company.session.user.company.id },
      select: { employeeNumber: true },
      orderBy: { employeeNumber: 'asc' },
    });
    return users.map((user) => user.employeeNumber);
  };

  it('starts each company at EMP-0001 and shows it on the profile', async () => {
    const company = await signUpCompany(testApp, { companyName: 'Numbers C' });
    expect(await numbersOf(company)).toEqual([1]);
    const profile = await testApp.http
      .get('/api/me')
      .set('Authorization', bearer(adminOf(company)))
      .expect(200);
    expect((profile.body as Profile).employment.employeeNumber).toBe('EMP-0001');
  });

  it('gives people added at the same moment different numbers, one after another', async () => {
    const company = await signUpCompany(testApp, { companyName: 'Numbers D' });
    const options = await formOptions(company);
    const added = await Promise.all(
      Array.from({ length: 10 }, () => addEmployee(adminOf(company), input(options))),
    );
    expect(added.map((response) => response.status)).toEqual(Array(10).fill(201));
    expect(await numbersOf(company)).toEqual(Array.from({ length: 11 }, (_, index) => index + 1));
  });

  it('does not reuse the number of someone who was removed', async () => {
    const company = await signUpCompany(testApp, { companyName: 'Numbers E' });
    const options = await formOptions(company);
    const first = (await addEmployee(adminOf(company), input(options)).expect(201))
      .body as EmployeeRow;
    await testApp.prisma.user.delete({ where: { id: first.id } });
    await addEmployee(adminOf(company), input(options)).expect(201);
    expect(await numbersOf(company)).toEqual([1, 3]);
  });
});
