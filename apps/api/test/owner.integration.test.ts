// BUG-F1: the person who created the company is its owner. Other admins cannot take the owner's role, status or
// address away, and ownership moves only by the owner's own hand, with a password and a mailed code.
import type {
  EmployeeFormOptions,
  EmployeeList,
  EmployeeRow,
  OtpChallenge,
  StepUpAction,
} from '@hrflow/shared';
import type request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addPerson,
  adminOf,
  codeFor,
  codesSentTo,
  createTestApp,
  mailTo,
  signUpCompany,
  TEST_PASSWORD,
  uniqueEmail,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
let company: SignedInCompany;
let owner: SignedInPerson;
let admin: SignedInPerson;
let ownerRow: EmployeeRow;
let roles: EmployeeFormOptions['roles'];

const as = ({ token }: SignedInPerson, call: request.Test) =>
  call.set('Authorization', `Bearer ${token}`);
const listFor = async (person: SignedInPerson) =>
  (await as(person, testApp.http.get('/api/employees')).expect(200)).body as EmployeeList;
const rowOf = async (id: string) =>
  (await listFor(owner)).items.find((row) => row.id === id) as EmployeeRow;

/** Saves the employee form with these fields changed, as the drawer does. */
function save(by: SignedInPerson, row: EmployeeRow, changes: object = {}): request.Test {
  return as(by, testApp.http.patch(`/api/employees/${row.id}`)).send({
    ...{ nameAr: row.name.ar, nameEn: row.name.en, email: row.email, phone: row.phone ?? '' },
    ...{ departmentId: null, roleId: row.role.id, joinedOn: row.joinedOn, active: true },
    ...changes,
  });
}
const roleId = (key: string) => roles.find((role) => role.key === key)?.id;

async function proofOf(person: SignedInPerson, email: string, action: StepUpAction) {
  await testApp.skipResendWait(email);
  const before = codesSentTo(testApp, email).length;
  const asked = await as(person, testApp.http.post('/api/auth/step-up'))
    .send({ action, currentPassword: TEST_PASSWORD })
    .expect(202);
  const { challengeId } = asked.body as OtpChallenge;
  return { challengeId, code: await codeFor(testApp, email, before + 1) };
}
const transfer = (by: SignedInPerson, to: string, stepUp: object) =>
  as(by, testApp.http.post(`/api/employees/${to}/transfer-ownership`)).send({ stepUp });
const NO_PROOF = { challengeId: '00000000-0000-4000-8000-000000000000', code: '000000' };

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp, { companyName: 'Owned company' });
  owner = adminOf(company);
  admin = await addPerson(testApp, company, 'admin');
  ownerRow = await rowOf(owner.id);
  roles = (
    (await as(owner, testApp.http.get('/api/employees/form-options')).expect(200))
      .body as EmployeeFormOptions
  ).roles;
});
afterAll(async () => {
  await testApp.close();
});

describe('BUG-F1 owner is protected', () => {
  it('BUG-F1 the creator is the one owner, and only they are told they are', async () => {
    const seen = await listFor(owner);
    expect(seen.items.filter((row) => row.isOwner).map((row) => row.id)).toEqual([owner.id]);
    expect(seen.viewerIsOwner).toBe(true);
    expect((await listFor(admin)).viewerIsOwner).toBe(false);
  });

  it.each([
    ['role', () => save(admin, ownerRow, { roleId: roleId('employee') })],
    ['status', () => save(admin, ownerRow, { active: false })],
    ['address', () => save(admin, ownerRow, { email: uniqueEmail('taken-over') })],
    ['account', () => as(admin, testApp.http.post(`/api/employees/${owner.id}/deactivate`))],
  ])('BUG-F1 another admin cannot change the owner’s %s', async (_what, attempt) => {
    expect((await attempt().expect(409)).body).toMatchObject({ code: 'OWNER_PROTECTED' });
    expect(await rowOf(owner.id)).toEqual(ownerRow);
  });

  it('leaves the harmless details to other admins, and other admins to each other', async () => {
    await save(admin, ownerRow, { jobTitle: 'Founder' }).expect(200);
    const third = await addPerson(testApp, company, 'admin');
    await as(admin, testApp.http.post(`/api/employees/${third.id}/deactivate`)).expect(200);
  });

  it('keeps the self-change protection for the owner too', async () => {
    for (const change of [{ roleId: roleId('employee') }, { active: false }]) {
      const refused = await save(owner, ownerRow, change).expect(409);
      expect(refused.body).toMatchObject({ code: 'CANNOT_CHANGE_SELF' });
    }
  });

  it('allows one owner per company in the database itself', async () => {
    await expect(
      testApp.prisma.user.update({ where: { id: admin.id }, data: { isOwner: true } }),
    ).rejects.toThrow();
  });
});

describe('BUG-F1 transferring the ownership', () => {
  it('is refused for anybody but the owner, before any code is looked at', async () => {
    const refused = await transfer(admin, admin.id, NO_PROOF).expect(403);
    expect(refused.body).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('needs an active admin of the same company', async () => {
    const employee = await addPerson(testApp, company, 'employee');
    const inactive = await addPerson(testApp, company, 'admin');
    await as(owner, testApp.http.post(`/api/employees/${inactive.id}/deactivate`)).expect(200);
    for (const id of [employee.id, inactive.id, owner.id])
      expect((await transfer(owner, id, NO_PROOF).expect(409)).body).toMatchObject({
        code: 'NEW_OWNER_NOT_ADMIN',
      });
    const stranger = await signUpCompany(testApp);
    await transfer(owner, adminOf(stranger).id, NO_PROOF).expect(404);
  });

  it('needs a code that was asked for this change', async () => {
    await transfer(owner, admin.id, NO_PROOF).expect((response) => {
      expect(response.status).toBeGreaterThanOrEqual(400);
    });
    const other = await proofOf(owner, company.email, 'sign_out_others');
    await transfer(owner, admin.id, other).expect(422);
    expect((await rowOf(owner.id)).isOwner).toBe(true);
  });

  it('moves the ownership, keeps the former owner an admin, audits it and mails both', async () => {
    const { email } = await testApp.prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
    const proof = await proofOf(owner, company.email, 'transfer_ownership');
    await transfer(owner, admin.id, proof).expect(204);
    expect(await rowOf(admin.id)).toMatchObject({ isOwner: true, role: { key: 'admin' } });
    expect(await rowOf(owner.id)).toMatchObject({ isOwner: false, role: { key: 'admin' } });
    const [entry] = await testApp.prisma.auditLog.findMany({
      where: { action: 'company.ownership_transferred', actorId: owner.id },
    });
    expect(entry).toMatchObject({ before: { ownerId: owner.id }, after: { ownerId: admin.id } });
    await mailTo(testApp, email, /You are now the owner of Owned company/);
    await mailTo(testApp, company.email, /ownership of Owned company on HRFlow was transferred/);
    // The protection moved along: the former owner is an admin like the others now.
    await as(owner, testApp.http.post(`/api/employees/${admin.id}/deactivate`)).expect(409);
    await transfer(owner, owner.id, NO_PROOF).expect(403);
  });
});
