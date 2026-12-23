// Who a leave request waits for: BUG-E2 (nobody else can approve), BUG-E5 (line manager, then the admins, in every
// place that names or counts them) and what happens when the approver changes while a request waits.
import type {
  EmployeeInput,
  EmployeeList,
  LeaveFormOptions,
  LeaveRequestDetail,
  PendingApprovals,
  PendingCount,
} from '@hrflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import { LeaveRoutingJob } from '../src/jobs/leave-routing.job.js';
import { runWithRequestContext } from '../src/tenancy/request-context.js';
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
let testApp: TestApp;
let company: SignedInCompany;
let owner: SignedInPerson;
let manager: SignedInPerson;
let employee: SignedInPerson;

const as = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const get = async <Body>(who: SignedInPerson, path: string) =>
  (await testApp.http.get(`/api${path}`).set(as(who)).expect(200)).body as Body;
const options = (who: SignedInPerson) => get<LeaveFormOptions>(who, '/leave/requests/form-options');
const detail = (who: SignedInPerson, id: string) =>
  get<LeaveRequestDetail>(who, `/leave/requests/${id}`);
const count = async (who: SignedInPerson) =>
  (await get<PendingCount>(who, '/leave/approvals/count')).pending;

async function send(who: SignedInPerson, change: Record<string, string> = {}) {
  const request = testApp.http.post('/api/leave/requests').set(as(who));
  const form = {
    ...{ type: 'unpaid', from: '2026-12-20', to: '2026-12-20' },
    ...{ reason: 'Family trip', intent: 'submit' },
    ...change,
  };
  for (const [name, value] of Object.entries(form)) void request.field(name, value);
  return (await request.expect(201)).body as LeaveRequestDetail;
}
const act = (path: string, body: object = {}) =>
  testApp.http.post(`/api${path}`).set(as(owner)).send(body);
const askedAbout = async (id: string) =>
  (
    await testApp.prisma.notification.findMany({
      where: { entityId: id, messageKey: 'leave.submitted', readAt: null },
    })
  )
    .map((notice) => notice.recipientId)
    .sort();
const reportsTo = (person: SignedInPerson, managerId: string | null) =>
  testApp.prisma.user.update({ where: { id: person.id }, data: { managerId } });

beforeAll(async () => {
  testApp = await createTestApp();
  vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(MONDAY);
});
beforeEach(async () => {
  company = await signUpCompany(testApp, { companyName: 'Routing' });
  owner = adminOf(company);
  manager = await addPerson(testApp, company, 'manager');
  employee = await addPerson(testApp, company, 'employee');
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('BUG-E2 the only possible approver asks for leave', () => {
  it('BUG-E2 is told before sending, and the request is approved with an audit entry', async () => {
    expect((await options(owner)).approver).toEqual({ kind: 'automatic', person: null });
    const draft = await send(owner, { intent: 'draft' });
    expect(draft).toMatchObject({ status: 'draft', approver: { kind: 'automatic' } });
    const sent = (await act(`/leave/requests/${draft.id}/submit`).expect(200))
      .body as LeaveRequestDetail;
    expect(sent).toMatchObject({
      status: 'approved',
      approver: null,
      decision: { by: null, automatic: true },
    });
    expect(sent.history.map(({ event, actor }) => [event, actor === null])).toEqual([
      ['auto_approved', true],
      ['submitted', false],
      ['created', false],
    ]);
    expect(await count(owner)).toBe(0);
  });

  it('BUG-E2 goes to another admin when there is one, but not to one who never accepted', async () => {
    const admin = await addPerson(testApp, company, 'admin');
    const waiting = await send(owner);
    expect(waiting).toMatchObject({ status: 'pending', approver: { person: { id: admin.id } } });
    expect(await askedAbout(waiting.id)).toEqual([admin.id]);
    await testApp.prisma.user.update({ where: { id: admin.id }, data: { awaitingPassword: true } });
    expect((await options(owner)).approver.kind).toBe('automatic');
  });

  it('BUG-E2 a waiting request is approved when its last approver leaves', async () => {
    const admin = await addPerson(testApp, company, 'admin');
    const waiting = await send(owner);
    await act(`/employees/${admin.id}/deactivate`).expect(200);
    expect(await detail(owner, waiting.id)).toMatchObject({
      status: 'approved',
      decision: { automatic: true },
    });
  });

  it('BUG-E2 the hourly job frees requests that were already stuck, and touches no other', async () => {
    const admin = await addPerson(testApp, company, 'admin');
    const stuck = await send(owner);
    const normal = await send(employee);
    await testApp.prisma.user.update({ where: { id: admin.id }, data: { status: 'inactive' } });
    const run = () =>
      runWithRequestContext({ companyId: company.session.user.company.id }, () =>
        testApp.app.get(LeaveRoutingJob).run(),
      );
    await run();
    await run();
    const after = await detail(owner, stuck.id);
    expect(after.history.filter(({ event }) => event === 'auto_approved')).toHaveLength(1);
    expect((await detail(owner, normal.id)).status).toBe('pending');
  });
});

describe('BUG-E5 one answer everywhere', () => {
  it('BUG-E5 names the line manager in the form, the request, the queue, the count and the notice', async () => {
    await reportsTo(employee, manager.id);
    const approver = { kind: 'manager', person: { id: manager.id } };
    expect((await options(employee)).approver).toMatchObject(approver);
    const request = await send(employee);
    expect(request.approver).toMatchObject(approver);
    expect(await askedAbout(request.id)).toEqual([manager.id]);
    const queueOf = async (who: SignedInPerson) =>
      (await get<PendingApprovals>(who, '/leave/approvals')).items;
    expect(await queueOf(manager)).toMatchObject([{ id: request.id, awaitsYou: true }]);
    expect(await count(manager)).toBe(1);
    // An admin sees it and may step in, but is not asked to.
    expect(await queueOf(owner)).toMatchObject([{ id: request.id, awaitsYou: false, approver }]);
    expect(await count(owner)).toBe(0);
    await act(`/leave/approvals/${request.id}/approve`).expect(200);
    expect(await askedAbout(request.id)).toEqual([]);
  });

  it.each([
    ['is inactive', { status: 'inactive' as const }],
    ['has not accepted the invite', { awaitingPassword: true }],
  ])('BUG-E5 goes to the admins when the line manager %s', async (_label, change) => {
    await reportsTo(employee, manager.id);
    await testApp.prisma.user.update({ where: { id: manager.id }, data: change });
    const request = await send(employee);
    expect(request.approver).toMatchObject({ kind: 'admins', person: { id: owner.id } });
    expect(await askedAbout(request.id)).toEqual([owner.id]);
    expect(await count(owner)).toBe(1);
  });

  it('BUG-E5 moves a waiting request when the role may no longer approve, and back', async () => {
    await reportsTo(employee, manager.id);
    const { id } = await send(employee);
    await setRolePermissions(testApp, company, 'manager', ['att.self', 'lv.req']);
    expect(await askedAbout(id)).toEqual([owner.id]);
    expect((await detail(employee, id)).approver).toMatchObject({ kind: 'admins' });
    await setRolePermissions(testApp, company, 'manager', ['att.self', 'lv.req', 'lv.team']);
    expect(await askedAbout(id)).toEqual([manager.id]);
  });

  it('BUG-E5 moves a waiting request to a new line manager', async () => {
    await reportsTo(employee, manager.id);
    const next = await addPerson(testApp, company, 'manager');
    const { id } = await send(employee);
    const row = (await get<EmployeeList>(owner, '/employees')).items.find(
      (person) => person.id === employee.id,
    );
    const input: Partial<EmployeeInput> = {
      ...{ nameAr: 'أحمد', nameEn: 'Ahmed', phone: '', active: true, departmentId: null },
      ...{ email: row?.email ?? '', roleId: row?.role.id ?? '', joinedOn: '2026-01-01' },
      managerId: next.id,
    };
    await testApp.http
      .patch(`/api/employees/${employee.id}`)
      .set(as(owner))
      .send(input)
      .expect(200);
    expect(await askedAbout(id)).toEqual([next.id]);
    expect(await count(next)).toBe(1);
    await testApp.http.get(`/api/leave/requests/${id}`).set(as(manager)).expect(404);
  });
});
