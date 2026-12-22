// BUG-F5: the activity log. Only audit.view opens it, the filters and pages are the server's, other companies and
// internal entries never show, and no value of any change leaves the server.
import {
  AUDIT_PAGE_SIZE,
  type AuditActors,
  type AuditPage,
  type EmployeeFormOptions,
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

let testApp: TestApp;
let company: SignedInCompany;
let other: SignedInCompany;
let employee: SignedInPerson;
let admin: { Authorization: string };

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp);
  other = await signUpCompany(testApp);
  employee = await addPerson(testApp, company, 'employee');
  admin = { Authorization: `Bearer ${adminOf(company).token}` };
});
afterAll(async () => {
  await testApp.close();
});

const get = (query = '', headers = admin) => testApp.http.get(`/api/audit${query}`).set(headers);
const read = async (query = '') => (await get(query).expect(200)).body as AuditPage;
const write = (row: { action: string; at?: string; actorId?: string | null; after?: object }) =>
  testApp.prisma.auditLog.create({
    data: {
      companyId: company.session.user.company.id,
      actorId: row.actorId === undefined ? company.session.user.id : row.actorId,
      action: row.action,
      entityType: 'employee',
      entityId: employee.id,
      ...(row.after ? { after: row.after } : {}),
      ...(row.at ? { createdAt: new Date(row.at) } : {}),
    },
  });

describe('BUG-F5 who may open the activity log', () => {
  it('BUG-F5 refuses people without audit.view and serves those who are given it', async () => {
    const asEmployee = { Authorization: `Bearer ${employee.token}` };
    await get('', asEmployee).expect(403);
    await testApp.http.get('/api/audit/actors').set(asEmployee).expect(403);
    await setRolePermissions(testApp, company, 'employee', ['att.self', 'audit.view']);
    await get('', asEmployee).expect(200);
    await setRolePermissions(testApp, company, 'employee', ['att.self', 'lv.req']);
  });

  it('BUG-F5 shows only the own company', async () => {
    const theirs = { Authorization: `Bearer ${adminOf(other).token}` };
    const { items } = (await get('', theirs).expect(200)).body as AuditPage;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.actor?.id !== company.session.user.id)).toBe(true);
    const actors = (await testApp.http.get('/api/audit/actors').set(theirs).expect(200))
      .body as AuditActors;
    expect(actors.map((actor) => actor.id)).toEqual([other.session.user.id]);
    const asked = await get(`?actor=${company.session.user.id}`, theirs).expect(200);
    expect((asked.body as AuditPage).total).toBe(0);
  });
});

describe('BUG-F5 what an entry says', () => {
  it('BUG-F5 names the changed details of a real edit and none of their values', async () => {
    const options = (await testApp.http.get('/api/employees/form-options').set(admin).expect(200))
      .body as EmployeeFormOptions;
    const row = await testApp.prisma.user.findUniqueOrThrow({ where: { id: employee.id } });
    const phone = '+201000000005';
    await testApp.http
      .patch(`/api/employees/${employee.id}`)
      .set(admin)
      .send({
        ...{ nameAr: row.nameAr, nameEn: row.nameEn, email: row.email, phone, active: true },
        ...{ jobTitle: 'Night guard', departmentId: null, joinedOn: '2026-01-01' },
        roleId: options.roles.find((role) => role.key === 'manager')?.id,
      })
      .expect(200);
    const page = await get('?action=employee.updated').expect(200);
    const [entry] = (page.body as AuditPage).items;
    expect(entry?.subject?.name?.ar).toBe(row.nameAr);
    expect(entry?.actor?.id).toBe(company.session.user.id);
    expect(entry?.changed).toEqual(expect.arrayContaining(['phone', 'jobTitle', 'role']));
    for (const secret of [phone, 'Night guard', row.email]) expect(page.text).not.toContain(secret);
  });

  it('BUG-F5 names a sensitive detail only to people with pp.sens', async () => {
    await write({ action: 'employee.sensitive_updated', after: { changed: ['disability'] } });
    const query = '?action=employee.sensitive_updated';
    expect((await read(query)).items[0]?.changed).toEqual(['disability']);
    const manager = await addPerson(testApp, company, 'manager');
    await setRolePermissions(testApp, company, 'manager', ['att.self', 'audit.view']);
    const seen = await get(query, { Authorization: `Bearer ${manager.token}` }).expect(200);
    expect((seen.body as AuditPage).items[0]?.changed).toEqual(['sensitive']);
    expect(seen.text).not.toContain('disability');
  });

  it('BUG-F5 BUG-F2 never shows or counts that an address belongs to another company', async () => {
    const before = await read();
    await write({ action: 'employee.address_in_other_company', after: { addressHash: 'abc' } });
    const after = await read();
    expect(after.total).toBe(before.total);
    expect(JSON.stringify(after)).not.toContain('other_company');
    await get('?action=employee.address_in_other_company').expect(400);
  });
});

describe('BUG-F5 filters and pages', () => {
  it('BUG-F5 filters by actor, entity, action and the company’s calendar days', async () => {
    // Cairo is UTC+2 in January: 22:30 UTC on the 9th is already the 10th there.
    await write({ action: 'employee.activated', at: '2020-01-09T22:30:00Z' });
    await write({ action: 'employee.activated', at: '2020-01-10T21:59:00Z', actorId: null });
    await write({ action: 'employee.deactivated', at: '2020-01-10T22:00:00Z' });
    const days = 'from=2020-01-10&to=2020-01-10';
    expect((await read(`?${days}`)).total).toBe(2);
    expect((await read(`?${days}&actor=system`)).items).toMatchObject([{ actor: null }]);
    expect((await read(`?${days}&actor=${company.session.user.id}`)).total).toBe(1);
    expect((await read(`?${days}&entity=employee`)).total).toBe(2);
    expect((await read(`?${days}&entity=holiday`)).total).toBe(0);
    expect((await read('?from=2020-01-11&to=2020-01-31&action=employee.deactivated')).total).toBe(
      1,
    );
    await get('?from=2020-01-11&to=2020-01-10').expect(400);
    await get('?page=0').expect(400);
  });

  it('BUG-F5 pages newest first without repeating or skipping entries', async () => {
    const at = '2019-05-01T10:00:00Z';
    const rows = AUDIT_PAGE_SIZE + 3;
    for (let index = 0; index < rows; index += 1)
      await write({ action: 'employee.invite_sent', at });
    const query = '?from=2019-05-01&to=2019-05-01';
    const [first, second] = [await read(query), await read(`${query}&page=2`)];
    expect([first.total, first.items.length, second.items.length]).toEqual([
      rows,
      AUDIT_PAGE_SIZE,
      3,
    ]);
    expect(new Set([...first.items, ...second.items].map((item) => item.id)).size).toBe(rows);
  });
});
