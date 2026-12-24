// What a person can do with their own request after saving it: withdraw a pending one (BUG-E3), edit or discard a
// draft (BUG-K2), which passes the same rules as a sent request (BUG-K3), and leave across two leave years.
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  LeaveFormOptions,
  LeaveRequestDetail,
  LeaveRequestList,
  MyLeaveBalances,
} from '@hrflow/shared';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  addPerson,
  adminOf,
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const MONDAY = new Date('2026-12-14T06:52:10Z');
const AN_HOUR_LATER = new Date('2026-12-14T07:52:10Z');
const PDF = Buffer.from('%PDF-1.7\nmedical report');
let testApp: TestApp;
let company: SignedInCompany;
let manager: SignedInPerson;
let ahmed: SignedInPerson;
let now: MockInstance<Clock['now']>;

const as = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const get = async <Body>(who: SignedInPerson, path: string) =>
  (await testApp.http.get(`/api/leave${path}`).set(as(who)).expect(200)).body as Body;
const post = (who: SignedInPerson, path: string, body: object = {}) =>
  testApp.http.post(`/api/leave${path}`).set(as(who)).send(body);
const FORM = {
  type: 'annual',
  from: '2026-12-20',
  to: '2026-12-22',
  reason: 'Family trip',
  intent: 'submit',
};
type Form = Partial<typeof FORM> & { savedFile?: string };

function send(method: 'post' | 'put', who: SignedInPerson, path: string, change: Form) {
  const request = testApp.http[method](`/api/leave/requests${path}`).set(as(who));
  for (const [name, value] of Object.entries({ ...FORM, ...change }))
    void request.field(name, value);
  return request;
}
const create = (change: Form = {}) => send('post', ahmed, '', change);
const edit = (id: string, change: Form = {}, who = ahmed) =>
  send('put', who, `/${id}`, { intent: 'draft', savedFile: 'keep', ...change });
const saved = async (change: Form = {}) =>
  (await create(change).expect(201)).body as LeaveRequestDetail;
const detail = (who: SignedInPerson, id: string) => get<LeaveRequestDetail>(who, `/requests/${id}`);
const storedFile = async (id: string) =>
  (await testApp.prisma.leaveRequest.findUniqueOrThrow({ where: { id } })).attachmentStorageKey;
const onDisk = (key: string | null) =>
  key !== null && existsSync(resolve(testApp.environment.UPLOAD_DIR, key));

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now');
});
beforeEach(async () => {
  now.mockReturnValue(MONDAY);
  company = await signUpCompany(testApp, { companyName: 'Lifecycle' });
  manager = await addPerson(testApp, company, 'manager');
  ahmed = await addPerson(testApp, company, 'employee');
  await testApp.prisma.user.update({ where: { id: ahmed.id }, data: { managerId: manager.id } });
});
afterAll(async () => {
  vi.restoreAllMocks();
  rmSync(resolve(testApp.environment.UPLOAD_DIR), { recursive: true, force: true });
  await testApp.close();
});

describe('BUG-E3 withdrawing a pending request', () => {
  it('BUG-E3 cancels it, frees the days, keeps the history and tells the approver', async () => {
    const request = await saved();
    expect(request.viewer.canWithdraw).toBe(true);
    now.mockReturnValue(AN_HOUR_LATER);
    const cancelled = (await post(ahmed, `/requests/${request.id}/withdraw`).expect(200))
      .body as LeaveRequestDetail;
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      decision: null,
      approver: null,
      viewer: { canWithdraw: false, canSubmit: false },
    });
    expect(cancelled.history[0]).toMatchObject({ event: 'withdrawn', actor: { id: ahmed.id } });
    const notices = await testApp.prisma.notification.findMany({
      where: { recipientId: manager.id, entityId: request.id },
      orderBy: { messageKey: 'asc' },
    });
    expect(notices.map(({ messageKey, readAt }) => [messageKey, readAt === null])).toEqual([
      ['leave.submitted', false],
      ['leave.withdrawn', true],
    ]);
    expect(await get(manager, '/approvals/count')).toEqual({ pending: 0 });
    expect((await detail(manager, request.id)).status).toBe('cancelled');
    await create().expect(201);
    const list = await get<LeaveRequestList>(ahmed, '/requests?status=cancelled');
    expect(list.items.map(({ id }) => id)).toEqual([request.id]);
  });

  it('BUG-E3 is only for the owner, and only before a decision', async () => {
    const { id } = await saved();
    await post(manager, `/requests/${id}/withdraw`).expect(404);
    await post(manager, `/approvals/${id}/approve`).expect(200);
    const late = await post(ahmed, `/requests/${id}/withdraw`).expect(409);
    expect(late.body).toMatchObject({ code: 'REQUEST_STATE_CHANGED' });
    expect((await detail(ahmed, id)).viewer.canWithdraw).toBe(false);
  });

  it('BUG-E3 lets exactly one of an approval and a withdrawal through', async () => {
    const { id } = await saved();
    const answers = await Promise.all([
      post(manager, `/approvals/${id}/approve`),
      post(ahmed, `/requests/${id}/withdraw`),
    ]);
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { status } = await detail(ahmed, id);
    const { account } = await get<MyLeaveBalances>(ahmed, '/balances');
    expect(account.available).toBe(status === 'approved' ? 12 : 15);
  });
});

describe('BUG-K2 drafts', () => {
  it('BUG-K2 can be edited and sent in one step', async () => {
    const draft = await saved({ intent: 'draft' });
    now.mockReturnValue(AN_HOUR_LATER);
    const change = { type: 'casual', from: '2026-12-27', to: '2026-12-28', reason: 'Moving' };
    const edited = (await edit(draft.id, change).expect(200)).body as LeaveRequestDetail;
    expect(edited).toMatchObject({ ...change, status: 'draft', days: 2, code: draft.code });
    expect(edited.history.map(({ event }) => event)).toEqual(['edited', 'created']);
    const sent = (await edit(draft.id, { ...change, intent: 'submit' }).expect(200))
      .body as LeaveRequestDetail;
    expect(sent.status).toBe('pending');
    await edit(draft.id, change).expect(409);
  });

  it('BUG-K2 keep, replace and remove their file, on the disk too', async () => {
    const draft = (
      await create({ intent: 'draft' }).attach('attachment', PDF, 'first.pdf').expect(201)
    ).body as LeaveRequestDetail;
    const first = await storedFile(draft.id);
    await edit(draft.id, { reason: 'New words' }).expect(200);
    expect(await storedFile(draft.id)).toBe(first);
    const replaced = (await edit(draft.id).attach('attachment', PDF, 'second.pdf').expect(200))
      .body as LeaveRequestDetail;
    expect(replaced.attachment?.name).toBe('second.pdf');
    expect(onDisk(first)).toBe(false);
    const second = await storedFile(draft.id);
    expect(onDisk(second)).toBe(true);
    // A refused edit leaves everything as it was.
    await edit(draft.id, { savedFile: 'remove', from: '2026-12-01' }).expect(422);
    expect(onDisk(second)).toBe(true);
    const removed = (await edit(draft.id, { savedFile: 'remove' }).expect(200))
      .body as LeaveRequestDetail;
    expect(removed.attachment).toBeNull();
    expect(onDisk(second)).toBe(false);
  });

  it('BUG-K2 can be discarded with their file, by their owner only', async () => {
    const draft = (
      await create({ intent: 'draft' }).attach('attachment', PDF, 'report.pdf').expect(201)
    ).body as LeaveRequestDetail;
    const file = await storedFile(draft.id);
    const remove = (who: SignedInPerson, id: string) =>
      testApp.http.delete(`/api/leave/requests/${id}`).set(as(who));
    await remove(manager, draft.id).expect(404);
    await edit(draft.id, {}, manager).expect(404);
    await remove(ahmed, draft.id).expect(204);
    expect(onDisk(file)).toBe(false);
    await testApp.http.get(`/api/leave/requests/${draft.id}`).set(as(ahmed)).expect(404);
    const audit = await testApp.prisma.auditLog.findMany({ where: { entityId: draft.id } });
    expect(audit.map(({ action }) => action)).toContain('leave_request.discarded');
    const pending = await saved();
    await remove(ahmed, pending.id).expect(409);
  });

  it.each([
    ['a taken period', { to: '2026-12-23' }, 'LEAVE_OVERLAP'],
    ['a past date', { from: '2026-12-10' }, 'LEAVE_IN_PAST'],
    ['more than the balance', { from: '2026-12-27', to: '2027-04-30' }, 'INSUFFICIENT_BALANCE'],
    ['leave they may not take', { type: 'hajj', from: '2027-01-03' }, 'HAJJ_SERVICE'],
  ])('BUG-K3 refuse %s as soon as they are saved', async (_label, change, code) => {
    await saved();
    const draft = await saved({ intent: 'draft', from: '2027-02-01', to: '2027-02-01' });
    const period = { to: '2027-01-05', ...change, intent: 'draft' };
    expect((await create(period)).body).toMatchObject({ code });
    expect((await edit(draft.id, period)).body).toMatchObject({ code });
  });

  it('are not sent once their first day has passed, until the date is changed', async () => {
    const draft = await saved({ intent: 'draft', from: '2026-12-15', to: '2026-12-15' });
    now.mockReturnValue(new Date('2026-12-16T06:52:10Z'));
    const sent = await post(ahmed, `/requests/${draft.id}/submit`).expect(422);
    expect(sent.body).toMatchObject({ code: 'LEAVE_IN_PAST' });
    const same = { from: '2026-12-15', to: '2026-12-17' };
    for (const intent of ['draft', 'submit'])
      expect((await edit(draft.id, { ...same, intent })).body).toMatchObject({
        code: 'LEAVE_IN_PAST',
      });
    expect((await detail(ahmed, draft.id)).status).toBe('draft');
    const changed = await edit(draft.id, {
      from: '2026-12-16',
      to: '2026-12-16',
      intent: 'submit',
    });
    expect(changed.body).toMatchObject({ status: 'pending', from: '2026-12-16' });
  });

  it('of sick leave that has begun need their document at once', async () => {
    const begun = { type: 'sick', intent: 'draft', from: '2026-12-13', to: '2026-12-13' };
    expect((await create(begun)).body).toMatchObject({ code: 'ATTACHMENT_REQUIRED' });
    const withFile = await create(begun).attach('attachment', PDF, 'report.pdf').expect(201);
    const { id } = withFile.body as LeaveRequestDetail;
    expect((await edit(id, { ...begun, savedFile: 'remove' })).body).toMatchObject({
      code: 'ATTACHMENT_REQUIRED',
    });
    const tooOld = await create({ ...begun, from: '2026-12-11', to: '2026-12-13' }).attach(
      'attachment',
      PDF,
      'report.pdf',
    );
    expect(tooOld.body).toMatchObject({ code: 'LEAVE_IN_PAST' });
  });

  it("go by the company's own day, not the server's", async () => {
    // 22:30 UTC on Monday is already Tuesday in Cairo, and still Monday in London.
    now.mockReturnValue(new Date('2026-12-14T22:30:00Z'));
    const monday = { from: '2026-12-14', to: '2026-12-14' };
    expect((await create(monday)).body).toMatchObject({ code: 'LEAVE_IN_PAST' });
    await testApp.prisma.company.update({
      where: { id: company.session.user.company.id },
      data: { timeZone: 'Europe/London' },
    });
    await saved(monday);
  });

  it('BUG-K3 may wait for the document, but are not sent without it', async () => {
    const draft = await saved({ type: 'sick', intent: 'draft' });
    const refused = await edit(draft.id, { type: 'sick', intent: 'submit' }).expect(422);
    expect(refused.body).toMatchObject({ code: 'ATTACHMENT_REQUIRED' });
    await post(ahmed, `/requests/${draft.id}/submit`).expect(422);
    await edit(draft.id, { type: 'sick', intent: 'submit' })
      .attach('attachment', PDF, 'report.pdf')
      .expect(200);
  });

  it('BUG-K5 have no submission date until they are sent', async () => {
    const draft = await saved({ intent: 'draft' });
    const list = () => get<LeaveRequestList>(ahmed, '/requests');
    expect((await list()).items[0]?.submittedAt).toBeNull();
    await post(ahmed, `/requests/${draft.id}/submit`).expect(200);
    expect((await list()).items[0]?.submittedAt).toBe(MONDAY.toISOString());
  });
});

describe('leave across two leave years', () => {
  /** Tue 29 to Thu 31 Dec 2026, then Sun 3 and Mon 4 Jan 2027. */
  const PERIOD = { from: '2026-12-29', to: '2027-01-04' };
  const usedIn = async (year: number) =>
    (
      await testApp.prisma.leaveBalance.findFirst({
        where: { userId: ahmed.id, year, leaveType: { key: 'annual' } },
      })
    )?.usedDays ?? 0;

  it('is shown, stored and charged in each year on its own', async () => {
    const request = await saved(PERIOD);
    expect(request).toMatchObject({
      days: 5,
      years: [
        { year: 2026, days: 3 },
        { year: 2027, days: 2 },
      ],
      balanceImpact: [
        { year: 2026, before: 15, after: 12 },
        { year: 2027, before: 33, after: 31 },
      ],
    });
    await post(manager, `/approvals/${request.id}/approve`).expect(200);
    expect([await usedIn(2026), await usedIn(2027)]).toEqual([3, 2]);
    const { annual } = await get<LeaveFormOptions>(ahmed, '/requests/form-options');
    expect(annual.years).toEqual([
      { year: 2026, credit: 15, used: 3 },
      { year: 2027, credit: 21, used: 2 },
    ]);
  });

  it('counts casual days against the cap of the year they fall in', async () => {
    const period = { type: 'casual', from: '2026-12-31', to: '2027-01-03' };
    const request = await saved(period);
    expect(request.balanceImpact.map(({ casual }) => casual?.usedAfter)).toEqual([1, 1]);
    const { usage } = await get<LeaveFormOptions>(ahmed, '/requests/form-options');
    expect(usage.casualDays).toEqual([
      { year: 2026, days: 1 },
      { year: 2027, days: 1 },
    ]);
  });

  it('is refused when the period ends after the next leave year', async () => {
    const refused = await create({ type: 'unpaid', from: '2027-12-30', to: '2028-01-04' });
    expect(refused.body).toMatchObject({ code: 'VALIDATION_FAILED', fields: { to: 'too_big' } });
  });

  it('BUG-E6 follows a new hire date at once', async () => {
    const admin = adminOf(company);
    await testApp.http
      .patch(`/api/employees/${ahmed.id}`)
      .set(as(admin))
      .send({
        ...{ nameAr: 'أحمد', nameEn: 'Ahmed', phone: '', active: true, departmentId: null },
        email: (await testApp.prisma.user.findUniqueOrThrow({ where: { id: ahmed.id } })).email,
        roleId: (await testApp.prisma.user.findUniqueOrThrow({ where: { id: ahmed.id } })).roleId,
        joinedOn: '2026-11-01',
        managerId: manager.id,
      })
      .expect(200);
    expect((await create()).body).toMatchObject({ code: 'SERVICE_TOO_SHORT' });
    expect((await get<MyLeaveBalances>(ahmed, '/balances')).annualFrom).toBe('2027-05-01');
  });
});
