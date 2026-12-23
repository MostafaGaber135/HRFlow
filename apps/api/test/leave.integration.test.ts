// Leave API on a real database with a pinned clock (Mon 14 Dec 2026): drafts and submissions, the rules the
// server enforces, who sees and decides what, balances under concurrency, comments, attachments and tenancy.
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ATTACHMENT_MAX_BYTES,
  type LeaveFormOptions,
  type LeaveOverview,
  type LeaveRequestDetail,
  type LeaveRequestList,
  type PendingApprovals,
  type RoleSummary,
  type SessionUser,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  createTestApp,
  signInAs,
  signUpCompany,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

interface Person {
  token: string;
  id: string;
}

const MONDAY = new Date('2026-12-14T06:52:10Z');
const AN_HOUR_LATER = new Date('2026-12-14T07:52:10Z');
const PDF = Buffer.from('%PDF-1.7\nmedical report');
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;
let manager: Person;
let otherManager: Person;
let foreignAdmin: Person;
let now: MockInstance<Clock['now']>;

const companyIdOf = (company: SignedInCompany) => company.session.user.company.id;
const adminA = (): Person => ({
  token: companyA.session.accessToken,
  id: companyA.session.user.id,
});

async function person(
  company: SignedInCompany,
  roleKey: 'employee' | 'manager',
  managerId?: string,
): Promise<Person> {
  const token = await signInAs(testApp, company, roleKey);
  const me = await testApp.http.get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  const { id } = me.body as SessionUser;
  if (managerId) await testApp.prisma.user.update({ where: { id }, data: { managerId } });
  return { token, id };
}
/** A fresh employee who reports to `manager`, so tests do not share balances or dates. */
const employee = () => person(companyA, 'employee', manager.id);

const get = (who: Person, path: string) =>
  testApp.http.get(`/api/leave${path}`).set('Authorization', `Bearer ${who.token}`);
const post = (who: Person, path: string, body: object = {}) =>
  testApp.http.post(`/api/leave${path}`).set('Authorization', `Bearer ${who.token}`).send(body);
const del = (who: Person, path: string) =>
  testApp.http.delete(`/api/leave${path}`).set('Authorization', `Bearer ${who.token}`);

const FORM = {
  type: 'annual',
  from: '2026-12-20',
  to: '2026-12-22',
  reason: 'Family trip',
  intent: 'submit',
};
function create(who: Person, change: Partial<typeof FORM> = {}) {
  const request = testApp.http
    .post('/api/leave/requests')
    .set('Authorization', `Bearer ${who.token}`);
  for (const [name, value] of Object.entries({ ...FORM, ...change }))
    void request.field(name, value);
  return request;
}
async function created(who: Person, change: Partial<typeof FORM> = {}) {
  return (await create(who, change).expect(201)).body as LeaveRequestDetail;
}
const usedDays = async (who: Person, type: string) =>
  ((await get(who, '/overview')).body as LeaveOverview).balances.find((row) => row.type === type)
    ?.usedDays;
const notices = (who: Person, messageKey: string) =>
  testApp.prisma.notification.findMany({ where: { recipientId: who.id, messageKey } });

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(MONDAY);
  companyA = await signUpCompany(testApp, { companyName: 'Leave A' });
  companyB = await signUpCompany(testApp, { companyName: 'Leave B' });
  manager = await person(companyA, 'manager');
  otherManager = await person(companyA, 'manager');
  foreignAdmin = { token: companyB.session.accessToken, id: companyB.session.user.id };
});

afterAll(async () => {
  vi.restoreAllMocks();
  rmSync(resolve(testApp.environment.UPLOAD_DIR), { recursive: true, force: true });
  await testApp.close();
});

describe('form options', () => {
  it('gives today, the calendar, the policy, this and next leave year and the approver', async () => {
    const ahmed = await employee();
    const body = (await get(ahmed, '/requests/form-options').expect(200)).body as LeaveFormOptions;
    expect(body.today).toBe('2026-12-14');
    expect(body.calendar.workingWeekdays).toEqual([0, 1, 2, 3, 4]);
    expect(body.approver).toMatchObject({ kind: 'manager', person: { id: manager.id } });
    expect(body.joinedOn).toBe('2026-01-01');
    expect(body.policy.annual.days).toBe(21);
    // Hired 1 Jan 2026: 15 days in the first year (Art. 124); the 21 of 2027 add to what is left of 2026.
    const balance = (type: string, year: number) =>
      body.balances.find((row) => row.type === type && row.year === year);
    expect(balance('annual', 2026)).toMatchObject({ totalDays: 15, remainingDays: 15 });
    expect(balance('annual', 2027)).toMatchObject({ remainingDays: 36 });
    expect(balance('casual', 2026)).toMatchObject({ totalDays: 7, remainingDays: 7 });
    expect(balance('sick', 2026)).toMatchObject({ totalDays: null, remainingDays: null });
    expect(body.usage).toEqual({
      casualDays: [],
      childbirthTimes: 0,
      hajjTimes: 0,
      maternityTimes: 0,
    });
    expect(body.toSettle).toBe(0);
  });
});

describe('creating a request', () => {
  it('counts the days itself, numbers it, tells the manager and keeps a history', async () => {
    const ahmed = await employee();
    const request = await created(ahmed, { from: '2026-12-23', to: '2026-12-27' });
    expect(request).toMatchObject({
      status: 'pending',
      days: 3,
      employee: { id: ahmed.id },
      lineManager: { id: manager.id },
      viewer: { canDecide: false, canSubmit: false },
    });
    expect(request.code).toMatch(/^R-\d+$/);
    expect(request.history.map((entry) => entry.event)).toEqual(['submitted', 'created']);
    const [notice] = await notices(manager, 'leave.submitted');
    expect(notice?.params).toEqual({
      actorId: ahmed.id,
      leaveType: 'annual',
      requestCode: request.code,
    });
  });

  it.each([
    ['past dates', { from: '2026-12-13', to: '2026-12-15' }, 422, 'LEAVE_IN_PAST'],
    ['a weekend only', { from: '2026-12-25', to: '2026-12-26' }, 422, 'NO_WORKING_DAYS'],
    ['more than the balance', { to: '2027-02-28' }, 422, 'INSUFFICIENT_BALANCE'],
    ['casual over two days', { type: 'casual', to: '2026-12-22' }, 422, 'CASUAL_TOO_LONG'],
    ['sick leave without a report', { type: 'sick' }, 422, 'ATTACHMENT_REQUIRED'],
    ['exam leave without ten days notice', { type: 'exam' }, 422, 'EXAM_NOTICE'],
    ['Hajj before five years of service', { type: 'hajj' }, 422, 'HAJJ_SERVICE'],
    ['two childbirth days', { type: 'childbirth' }, 422, 'CHILDBIRTH_TOO_LONG'],
    ['no reason', { reason: ' ' }, 400, 'VALIDATION_FAILED'],
    ['a reversed range', { to: '2026-12-19' }, 400, 'VALIDATION_FAILED'],
    ['a far year', { from: '2028-12-20', to: '2028-12-20' }, 400, 'VALIDATION_FAILED'],
    ['an unknown type', { type: 'sabbatical' }, 400, 'VALIDATION_FAILED'],
  ])('refuses %s', async (_label, change, status, code) => {
    const response = await create(await employee(), change).expect(status);
    expect(response.body).toMatchObject({ code });
  });

  it('refuses days that another live request already holds', async () => {
    const ahmed = await employee();
    await created(ahmed);
    const overlap = await create(ahmed, { from: '2026-12-22', to: '2026-12-23' }).expect(409);
    expect(overlap.body).toMatchObject({ code: 'LEAVE_OVERLAP' });
  });

  it('lets only one of two identical requests sent together through', async () => {
    const ahmed = await employee();
    const statuses = (await Promise.all([create(ahmed), create(ahmed)])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it('does not limit unpaid leave by a balance', async () => {
    const request = await created(await employee(), { type: 'unpaid', to: '2027-02-28' });
    expect(request.days).toBeGreaterThan(40);
  });

  it('sends the request to the company admins when there is no line manager', async () => {
    const loner = await person(companyA, 'employee');
    const request = await created(loner);
    expect(request.lineManager).toBeNull();
    const sent = await notices(adminA(), 'leave.submitted');
    expect(sent.map((notice) => notice.entityId)).toContain(request.id);
  });

  it('always needs a report for sick leave: a draft may wait, sending it may not', async () => {
    await testApp.prisma.company.update({
      where: { id: companyIdOf(companyA) },
      data: { attachmentsAllowed: false },
    });
    const ahmed = await employee();
    const draft = await created(ahmed, { type: 'sick', intent: 'draft' });
    const unsent = await post(ahmed, `/requests/${draft.id}/submit`).expect(422);
    expect(unsent.body).toMatchObject({ code: 'ATTACHMENT_REQUIRED' });
    // Files are off for the company, yet a type that needs a document still takes one.
    await create(ahmed, { type: 'sick', to: '2026-12-21' })
      .attach('attachment', PDF, 'report.pdf')
      .expect(201);
    await create(await employee())
      .attach('attachment', PDF, 'report.pdf')
      .expect(422);
    await testApp.prisma.company.update({
      where: { id: companyIdOf(companyA) },
      data: { attachmentsAllowed: true },
    });
  });

  it('counts casual days against seven a year and charges them to the annual account', async () => {
    const ahmed = await employee();
    const casual = async (from: string, to: string) =>
      (await created(ahmed, { type: 'casual', from, to })).id;
    const periods: [string, string][] = [
      ['2026-12-15', '2026-12-16'],
      ['2026-12-17', '2026-12-20'],
      ['2026-12-21', '2026-12-22'],
    ];
    for (const [from, to] of periods)
      await post(manager, `/approvals/${await casual(from, to)}/approve`).expect(200);
    const refused = await create(ahmed, { type: 'casual', from: '2026-12-23', to: '2026-12-24' });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ code: 'CASUAL_YEAR_LIMIT' });
    await created(ahmed, { type: 'casual', from: '2026-12-23', to: '2026-12-23' });
    expect(await usedDays(ahmed, 'annual')).toBe(6);
    expect(await usedDays(ahmed, 'casual')).toBe(6);
  });

  it('BUG-E1 gives maternity leave only to someone recorded as female, never by default', async () => {
    const mona = await employee();
    const unknown = await create(mona, { type: 'maternity', to: '2027-03-31', intent: 'draft' });
    expect(unknown.body).toMatchObject({ code: 'MATERNITY_GENDER_MISSING' });
    await testApp.prisma.user.update({ where: { id: mona.id }, data: { gender: 'male' } });
    const refused = await create(mona, { type: 'maternity', to: '2027-03-31' })
      .attach('attachment', PDF, 'certificate.pdf')
      .expect(422);
    expect(refused.body).toMatchObject({ code: 'MATERNITY_NOT_ELIGIBLE' });
    await testApp.prisma.user.update({ where: { id: mona.id }, data: { gender: 'female' } });
    const request = (
      await create(mona, { type: 'maternity', to: '2027-04-19' })
        .attach('attachment', PDF, 'certificate.pdf')
        .expect(201)
    ).body as LeaveRequestDetail;
    expect(request.days).toBe(121);
    const hana = await employee();
    await testApp.prisma.user.update({ where: { id: hana.id }, data: { gender: 'female' } });
    const tooLong = await create(hana, { type: 'maternity', to: '2027-04-21' })
      .attach('attachment', PDF, 'certificate.pdf')
      .expect(422);
    expect(tooLong.body).toMatchObject({ code: 'MATERNITY_TOO_LONG' });
  });

  it('gives Hajj leave after five years of service, once', async () => {
    const pilgrim = await employee();
    await testApp.prisma.user.update({
      where: { id: pilgrim.id },
      data: { joinedOn: new Date('2020-01-01T00:00:00Z') },
    });
    const hajj = { type: 'hajj', from: '2027-01-03', to: '2027-02-01' };
    const first = await created(pilgrim, hajj);
    expect(first.days).toBe(30);
    await post(manager, `/approvals/${first.id}/approve`).expect(200);
    const again = await create(pilgrim, { ...hajj, from: '2027-03-01', to: '2027-03-02' });
    expect(again.body).toMatchObject({ code: 'HAJJ_LIMIT' });
  });
});

describe('drafts', () => {
  it('stay private to their owner until submitted, then can be submitted only once', async () => {
    const ahmed = await employee();
    const draft = await created(ahmed, { intent: 'draft' });
    expect(draft).toMatchObject({ status: 'draft', viewer: { canSubmit: true } });
    await get(manager, `/requests/${draft.id}`).expect(404);
    await post(manager, `/approvals/${draft.id}/approve`).expect(404);
    await post(manager, `/requests/${draft.id}/submit`).expect(404);

    const sent = await post(ahmed, `/requests/${draft.id}/submit`).expect(200);
    expect(sent.body).toMatchObject({ status: 'pending', viewer: { canSubmit: false } });
    await get(manager, `/requests/${draft.id}`).expect(200);
    const again = await post(ahmed, `/requests/${draft.id}/submit`).expect(409);
    expect(again.body).toMatchObject({ code: 'REQUEST_STATE_CHANGED' });
  });

  it('are checked again when submitted', async () => {
    const ahmed = await employee();
    const draft = await created(ahmed, { intent: 'draft' });
    await created(ahmed);
    const refused = await post(ahmed, `/requests/${draft.id}/submit`).expect(409);
    expect(refused.body).toMatchObject({ code: 'LEAVE_OVERLAP' });
  });
});

describe('my requests', () => {
  it('lists only your own, newest first, filtered by status', async () => {
    const ahmed = await employee();
    const draft = await created(ahmed, { intent: 'draft' });
    const sent = await created(ahmed);
    const codes = async (query: string) =>
      ((await get(ahmed, `/requests${query}`).expect(200)).body as LeaveRequestList).items.map(
        (item) => item.code,
      );
    expect((await codes('')).sort()).toEqual([draft.code, sent.code].sort());
    expect(await codes('?status=draft')).toEqual([draft.code]);
    expect(await codes('?status=approved')).toEqual([]);
    await get(ahmed, '/requests?status=unknown').expect(400);
  });
});

describe('approvals', () => {
  it('show a manager their own team, an admin the company, and an employee nothing', async () => {
    const ahmed = await employee();
    const request = await created(ahmed);
    const queue = async (who: Person) =>
      ((await get(who, '/approvals').expect(200)).body as PendingApprovals).items.map((i) => i.id);
    expect(await queue(manager)).toContain(request.id);
    expect(await queue(otherManager)).not.toContain(request.id);
    expect(await queue(adminA())).toContain(request.id);
    expect(await queue(foreignAdmin)).toEqual([]);
    await get(ahmed, '/approvals').expect(403);
    await get(ahmed, '/approvals/count').expect(403);
    const { pending } = (await get(manager, '/approvals/count')).body as { pending: number };
    expect(pending).toBe((await queue(manager)).length);
  });

  it('charge the balance once, record the comment and tell the employee', async () => {
    const ahmed = await employee();
    const request = await created(ahmed);
    now.mockReturnValue(AN_HOUR_LATER);
    const path = `/approvals/${request.id}/approve`;
    const approved = (await post(manager, path, { comment: 'Enjoy' }).expect(200))
      .body as LeaveRequestDetail;
    expect(approved).toMatchObject({ status: 'approved', decision: { by: { id: manager.id } } });
    expect(approved.comments.map((comment) => comment.body)).toEqual(['Enjoy']);
    expect(approved.history.map((entry) => entry.event)).toEqual([
      'commented',
      'approved',
      'submitted',
      'created',
    ]);
    expect(await usedDays(ahmed, 'annual')).toBe(3);
    expect(await notices(ahmed, 'leave.approved')).toHaveLength(1);

    now.mockReturnValue(MONDAY);
    const again = await post(manager, path).expect(409);
    expect(again.body).toMatchObject({ code: 'REQUEST_STATE_CHANGED' });
    expect(await usedDays(ahmed, 'annual')).toBe(3);
  });

  it('charge once when two reviewers approve at the same moment', async () => {
    const ahmed = await employee();
    const { id } = await created(ahmed);
    const results = await Promise.all(
      [manager, adminA()].map((who) => post(who, `/approvals/${id}/approve`)),
    );
    expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await usedDays(ahmed, 'annual')).toBe(3);
  });

  it('never overspend: the second approval is refused and stays pending', async () => {
    const ahmed = await employee();
    await testApp.prisma.leaveAdjustment.create({
      data: {
        companyId: companyIdOf(companyA),
        userId: ahmed.id,
        year: 2026,
        days: -10,
        reason: 'Test',
      },
    });
    const first = await created(ahmed, { from: '2026-12-20', to: '2026-12-23' });
    const second = await created(ahmed, { from: '2026-12-27', to: '2026-12-30' });
    await post(manager, `/approvals/${first.id}/approve`).expect(200);
    const refused = await post(manager, `/approvals/${second.id}/approve`).expect(422);
    expect(refused.body).toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    const after = await get(manager, `/requests/${second.id}`).expect(200);
    expect(after.body).toMatchObject({ status: 'pending', decision: null });
    expect(await usedDays(ahmed, 'annual')).toBe(4);
  });

  it('need a comment to reject, and a rejection leaves the balance alone', async () => {
    const ahmed = await employee();
    const request = await created(ahmed);
    const path = `/approvals/${request.id}/reject`;
    const refused = await post(manager, path, { comment: '  ' }).expect(400);
    expect(refused.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    const rejected = await post(manager, path, { comment: 'Busy week' }).expect(200);
    expect(rejected.body).toMatchObject({ status: 'rejected' });
    expect(await usedDays(ahmed, 'annual')).toBe(0);
    expect(await notices(ahmed, 'leave.rejected')).toHaveLength(1);
    await created(ahmed);
  });

  it("mail the reason of a rejection, escaped, shortened and in the reader's language", async () => {
    const ahmed = await employee();
    await testApp.prisma.user.update({ where: { id: ahmed.id }, data: { locale: 'ar' } });
    const { email } = await testApp.prisma.user.findUniqueOrThrow({ where: { id: ahmed.id } });
    const request = await created(ahmed);
    const reason = `<b>ضغط</b> العمل\nهذا الأسبوع ${'x'.repeat(400)}`;
    await post(manager, `/approvals/${request.id}/reject`, { comment: reason }).expect(200);
    const mail = await vi.waitFor(() => {
      const found = testApp.outbox.find((sent) => sent.to === email && /السبب/.test(sent.text));
      if (!found) throw new Error('No rejection mail yet');
      return found;
    }, 10_000);
    expect(mail.html).toContain('&lt;b&gt;ضغط&lt;/b&gt; العمل هذا الأسبوع');
    expect(mail.html).not.toContain('<b>ضغط</b>');
    expect(mail.text).toContain('<b>ضغط</b> العمل هذا الأسبوع');
    expect(mail.text).toMatch(/x…/);
    expect(mail.text).not.toContain('x'.repeat(300));
  });

  it("clear the bell: opening a request reads its notices, deciding it clears the reviewers' ones", async () => {
    const unread = (who: Person, requestId: string) =>
      testApp.prisma.notification.count({
        where: { recipientId: who.id, entityId: requestId, readAt: null },
      });
    const ahmed = await employee();
    const opened = await created(ahmed);
    expect(await unread(manager, opened.id)).toBe(1);
    await get(manager, `/requests/${opened.id}`).expect(200);
    expect(await unread(manager, opened.id)).toBe(0);
    const decided = await created(ahmed, { from: '2026-12-29', to: '2026-12-29' });
    expect(await unread(manager, decided.id)).toBe(1);
    await post(adminA(), `/approvals/${decided.id}/approve`).expect(200);
    expect(await unread(manager, decided.id)).toBe(0);
    expect(await unread(ahmed, decided.id)).toBe(1);
    await get(ahmed, `/requests/${decided.id}`).expect(200);
    expect(await unread(ahmed, decided.id)).toBe(0);
  });

  it('are refused for your own request, another team, an employee and another company', async () => {
    // The admin joined today, so only a type without a balance is open to them yet.
    const own = await created(adminA(), { type: 'unpaid', from: '2026-12-29', to: '2026-12-29' });
    await post(adminA(), `/approvals/${own.id}/approve`).expect(403);
    const ahmed = await employee();
    const { id } = await created(ahmed);
    await post(otherManager, `/approvals/${id}/approve`).expect(404);
    await post(foreignAdmin, `/approvals/${id}/approve`).expect(404);
    await post(ahmed, `/approvals/${id}/approve`).expect(403);
    const after = await get(ahmed, `/requests/${id}`).expect(200);
    expect(after.body).toMatchObject({ status: 'pending' });
  });
});

describe('request detail and comments', () => {
  it('are closed to colleagues, other teams and other companies', async () => {
    const ahmed = await employee();
    const { id } = await created(ahmed);
    const colleague = await employee();
    for (const stranger of [colleague, otherManager, foreignAdmin]) {
      await get(stranger, `/requests/${id}`).expect(404);
      await post(stranger, `/requests/${id}/comments`, { body: 'hi' }).expect(404);
      await get(stranger, `/requests/${id}/attachment`).expect(404);
    }
    await get(ahmed, `/requests/${UNKNOWN_ID}`).expect(404);
    await get(ahmed, '/requests/not-an-id').expect(400);
    expect(await testApp.prisma.requestComment.count({ where: { requestId: id } })).toBe(0);
  });

  it('are deleted by their author or an admin only, audited, and the text is never returned', async () => {
    const ahmed = await employee();
    const { id } = await created(ahmed);
    const add = async (who: Person, body: string) => {
      const added = await post(who, `/requests/${id}/comments`, { body }).expect(201);
      return (added.body as LeaveRequestDetail).comments.at(-1)?.id ?? '';
    };
    const remove = (who: Person, commentId: string) =>
      del(who, `/requests/${id}/comments/${commentId}`);
    const mine = await add(ahmed, 'mistake');
    const theirs = await add(manager, 'from the manager');
    await remove(manager, mine).expect(403);
    await remove(foreignAdmin, mine).expect(404);
    const after = await remove(ahmed, mine).expect(200);
    expect((after.body as LeaveRequestDetail).comments).toMatchObject([
      { id: theirs, canDelete: false },
    ]);
    expect(JSON.stringify(after.body)).not.toContain('mistake');
    const { history } = after.body as LeaveRequestDetail;
    expect(history.find(({ event }) => event === 'comment_deleted')?.actor?.id).toBe(ahmed.id);
    await remove(ahmed, mine).expect(404);
    await remove(adminA(), theirs).expect(200);
    const rows = await testApp.prisma.requestComment.findMany({ where: { requestId: id } });
    expect(rows.map(({ deletedById }) => deletedById).sort()).toEqual(
      [ahmed.id, adminA().id].sort(),
    );
  });

  it('keep the reason of a rejection, whoever asks', async () => {
    const ahmed = await employee();
    const { id } = await created(ahmed);
    await post(manager, `/approvals/${id}/reject`, { comment: 'Too busy' }).expect(200);
    const detail = (await get(manager, `/requests/${id}`).expect(200)).body as LeaveRequestDetail;
    expect(detail.comments).toMatchObject([{ body: 'Too busy', canDelete: false }]);
    for (const who of [manager, adminA()]) {
      const refused = await del(who, `/requests/${id}/comments/${detail.comments[0]?.id ?? ''}`);
      expect([refused.status, (refused.body as { code: string }).code]).toEqual([
        409,
        'REJECTION_REASON_KEPT',
      ]);
    }
  });

  it('tell the other side about a comment', async () => {
    const ahmed = await employee();
    const { id } = await created(ahmed);
    await post(manager, `/requests/${id}/comments`, { body: 'Who covers for you?' }).expect(201);
    const reply = await post(ahmed, `/requests/${id}/comments`, { body: ' Mona ' }).expect(201);
    const { comments } = reply.body as LeaveRequestDetail;
    expect(comments.map((comment) => comment.body).sort()).toEqual(['Mona', 'Who covers for you?']);
    expect(await notices(ahmed, 'leave.commented')).toHaveLength(1);
    const heard = await notices(manager, 'leave.commented');
    expect(heard.filter((notice) => notice.entityId === id)).toHaveLength(1);
    await post(ahmed, `/requests/${id}/comments`, { body: '' }).expect(400);
  });
});

describe('attachments', () => {
  const uploads = () => {
    const folder = resolve(testApp.environment.UPLOAD_DIR, companyIdOf(companyA));
    return existsSync(folder) ? readdirSync(folder).length : 0;
  };

  it('come back byte for byte, as a download with the Arabic name, to owner, manager and admin', async () => {
    const ahmed = await employee();
    const response = await create(ahmed, { type: 'sick' })
      .attach('attachment', PDF, 'تقرير طبي.pdf')
      .expect(201);
    const request = response.body as LeaveRequestDetail;
    expect(request.attachment).toEqual({ name: 'تقرير طبي.pdf', downloadable: true });
    for (const reader of [ahmed, manager, adminA()]) {
      const file = await get(reader, `/requests/${request.id}/attachment`).expect(200);
      expect(file.body).toEqual(PDF);
      expect(file.headers).toMatchObject({
        'content-type': 'application/pdf',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
      });
      expect(file.headers['content-security-policy']).toContain("default-src 'none'");
      expect(file.headers['content-disposition']).toBe(
        `attachment; filename="attachment"; filename*=UTF-8''${encodeURIComponent('تقرير طبي.pdf')}`,
      );
    }
    for (const stranger of [await employee(), otherManager, foreignAdmin])
      await get(stranger, `/requests/${request.id}/attachment`).expect(404);
  });

  it.each([
    ['a damaged .pdf', Buffer.from('not a pdf'), 'report.pdf', 422, 'ATTACHMENT_MISMATCH'],
    ['a PDF named .png', PDF, 'report.png', 422, 'ATTACHMENT_MISMATCH'],
    ['a PDF named .html', PDF, 'report.html', 422, 'ATTACHMENT_INVALID'],
    [
      'a file over 5 MB',
      Buffer.concat([PDF, Buffer.alloc(ATTACHMENT_MAX_BYTES)]),
      'big.pdf',
      413,
      'PAYLOAD_TOO_LARGE',
    ],
  ])('refuse %s and keep nothing on disk', async (_label, content, name, status, code) => {
    const before = uploads();
    await create(await employee())
      .attach('attachment', content, name)
      .expect(status)
      .expect(({ body }) => {
        expect(body).toMatchObject({ code });
      });
    expect(uploads()).toBe(before);
  });

  it('are removed again when the request itself is refused', async () => {
    const before = uploads();
    await create(await employee(), { from: '2026-12-25', to: '2026-12-25' })
      .attach('attachment', PDF, 'report.pdf')
      .expect(422);
    expect(uploads()).toBe(before);
  });

  it('never use the client path, and need a signed-in user', async () => {
    const request = (
      await create(await employee())
        .attach('attachment', PDF, '../../evil.pdf')
        .expect(201)
    ).body as LeaveRequestDetail;
    expect(request.attachment?.name).toBe('evil.pdf');
    await testApp.http.get(`/api/leave/requests/${request.id}/attachment`).expect(401);
    await testApp.http.post('/api/leave/requests').attach('attachment', PDF, 'a.pdf').expect(401);
  });
});

describe('approvals by permission', () => {
  /** Gives the managers of their own company exactly `permissions`. */
  async function reviewerWith(permissions: string[]) {
    const company = await signUpCompany(testApp, { companyName: 'Leave permissions' });
    const token = { Authorization: `Bearer ${company.session.accessToken}` };
    const roles = (await testApp.http.get('/api/roles').set(token).expect(200))
      .body as RoleSummary[];
    const roleId = roles.find((role) => role.key === 'manager')?.id;
    await testApp.http
      .put('/api/roles/permissions')
      .set(token)
      .send({ roles: [{ roleId, permissions }] })
      .expect(200);
    await created(await person(company, 'employee'));
    return person(company, 'manager');
  }

  it('opens the queue and the request to someone with lv.all alone', async () => {
    const reviewer = await reviewerWith(['lv.all']);
    const queue = (await get(reviewer, '/approvals').expect(200)).body as PendingApprovals;
    expect(queue.total).toBe(1);
    const id = queue.items[0]?.id ?? '';
    await get(reviewer, `/requests/${id}`).expect(200);
    await post(reviewer, `/approvals/${id}/approve`).expect(200);
  });

  it('limits lv.team alone to the reviewer’s own team, and refuses everyone else', async () => {
    const reviewer = await reviewerWith(['lv.team']);
    const queue = (await get(reviewer, '/approvals').expect(200)).body as PendingApprovals;
    expect(queue.total).toBe(0);
    await get(await reviewerWith(['lv.req']), '/approvals').expect(403);
  });
});
