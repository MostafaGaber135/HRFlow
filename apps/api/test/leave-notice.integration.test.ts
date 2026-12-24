// Notice periods as company settings (a late request is taken, marked, and shown to the approver) and the reminders
// about leave nobody decided: to the approver, then to the Company Admins, each once.
import {
  DEFAULT_LEAVE_POLICY,
  type LeaveRequestDetail,
  type NotificationList,
  type PendingApprovals,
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
import { LeaveRemindersJob } from '../src/jobs/leave-reminders.job.js';
import { runWithRequestContext } from '../src/tenancy/request-context.js';
import {
  addPerson,
  adminOf,
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const MONDAY = '2026-12-14';
const PDF = Buffer.from('%PDF-1.7\n');
const at = (date: string) => new Date(`${date}T06:52:10Z`);

let testApp: TestApp;
let company: SignedInCompany;
let companyId: string;
let owner: SignedInPerson;
let manager: SignedInPerson;
let employee: SignedInPerson;
let now: MockInstance<Clock['now']>;

const auth = ({ token }: SignedInPerson) => ({ Authorization: `Bearer ${token}` });

function send(type: string, from: string, file = false) {
  const form = testApp.http.post('/api/leave/requests').set(auth(employee));
  for (const [key, value] of Object.entries({
    ...{ type, from, to: from, reason: 'Family matters', intent: 'submit' },
  }))
    void form.field(key, value);
  return file ? form.attach('attachment', PDF, 'note.pdf') : form;
}

const remind = (date: string) => {
  now.mockReturnValue(at(date));
  return runWithRequestContext({ companyId }, () => testApp.app.get(LeaveRemindersJob).run());
};
const sentTo = async (messageKey: string) =>
  (await testApp.prisma.notification.findMany({ where: { companyId, messageKey } }))
    .map(({ recipientId }) => recipientId)
    .sort();

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now');
});
beforeEach(async () => {
  now.mockReturnValue(at(MONDAY));
  company = await signUpCompany(testApp, { companyName: 'Notice' });
  companyId = company.session.user.company.id;
  owner = adminOf(company);
  manager = await addPerson(testApp, company, 'manager');
  employee = await addPerson(testApp, company, 'employee');
  await testApp.prisma.user.update({
    where: { id: employee.id },
    data: { managerId: manager.id },
  });
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('the notice period', () => {
  const lateOf = async (type: string, from: string, file = false) => {
    const response = await send(type, from, file);
    expect(response.body).toMatchObject({ status: 'pending' });
    return (response.body as LeaveRequestDetail).lateNotice;
  };

  it('is seven days for annual leave: a later request is taken and marked for the approver', async () => {
    expect(await lateOf('annual', '2026-12-21')).toBe(false);
    expect(await lateOf('annual', '2026-12-20')).toBe(true);
    const inbox = (await testApp.http.get('/api/leave/approvals').set(auth(manager)).expect(200))
      .body as PendingApprovals;
    expect(Object.fromEntries(inbox.items.map((row) => [row.from, row.lateNotice]))).toEqual({
      '2026-12-21': false,
      '2026-12-20': true,
    });
  });

  it('is the same day for casual leave', async () => {
    expect(await lateOf('casual', MONDAY)).toBe(false);
  });

  it('is two days after the first day for a sick note; nothing else may start in the past', async () => {
    now.mockReturnValue(at('2026-12-16'));
    expect(await lateOf('sick', '2026-12-14', true)).toBe(false);
    for (const [type, from] of [
      ['sick', '2026-12-13'],
      ['casual', '2026-12-15'],
      ['annual', '2026-12-15'],
      ['unpaid', '2026-12-15'],
    ] as const)
      expect((await send(type, from, type === 'sick')).body).toMatchObject({
        code: 'LEAVE_IN_PAST',
      });
  });

  it('follows the company settings, and a stored request keeps its mark', async () => {
    const before = (await send('annual', '2026-12-20')).body as LeaveRequestDetail;
    const save = (notice: object) =>
      testApp.http
        .put('/api/company/settings')
        .set(auth(owner))
        .send({
          leavePolicy: {
            ...DEFAULT_LEAVE_POLICY,
            notice: { ...DEFAULT_LEAVE_POLICY.notice, ...notice },
          },
        });
    expect((await save({ annualDaysBefore: -1 })).status).toBe(400);
    expect((await save({ annualDaysBefore: 3 })).status).toBe(200);
    expect(await lateOf('annual', '2026-12-17')).toBe(false);
    expect(await lateOf('annual', '2026-12-16')).toBe(true);
    const after = await testApp.http
      .get(`/api/leave/requests/${before.id}`)
      .set(auth(employee))
      .expect(200);
    expect((after.body as LeaveRequestDetail).lateNotice).toBe(true);
  });
});

describe('reminders about undecided leave', () => {
  it('go to the approver after two days and the day before, then to the admins, each once', async () => {
    const { id } = (await send('annual', '2026-12-21')).body as LeaveRequestDetail;
    await remind('2026-12-15');
    expect(await sentTo('leave.reminderWaiting')).toEqual([]);
    for (const day of ['2026-12-16', '2026-12-16', '2026-12-17']) await remind(day);
    expect(await sentTo('leave.reminderWaiting')).toEqual([manager.id]);
    expect(await sentTo('leave.reminderStarting')).toEqual([]);
    await Promise.all([remind('2026-12-20'), remind('2026-12-20')]);
    expect(await sentTo('leave.reminderStarting')).toEqual([manager.id]);
    expect(await sentTo('leave.startedUndecided')).toEqual([]);
    for (const day of ['2026-12-21', '2026-12-22']) await remind(day);
    expect(await sentTo('leave.startedUndecided')).toEqual([owner.id]);

    // Once it is decided there is nothing left to do, so the reminders count as read.
    await testApp.http.post(`/api/leave/approvals/${id}/approve`).set(auth(manager)).send({});
    const left = await testApp.prisma.notification.count({
      where: {
        ...{ companyId, readAt: null },
        messageKey: { in: ['leave.reminderWaiting', 'leave.startedUndecided'] },
      },
    });
    expect(left).toBe(0);
    const inbox = (await testApp.http.get('/api/notifications').set(auth(owner)).expect(200))
      .body as NotificationList;
    expect(JSON.stringify(inbox)).not.toContain('Piasters');
  });

  it('stay silent about decided leave', async () => {
    const { id } = (await send('annual', '2026-12-21')).body as LeaveRequestDetail;
    await testApp.http
      .post(`/api/leave/approvals/${id}/approve`)
      .set(auth(manager))
      .send({})
      .expect(200);
    await remind('2026-12-21');
    expect(await sentTo('leave.startedUndecided')).toEqual([]);
  });
});
