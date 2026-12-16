// Background jobs on real Postgres and Redis: each one acts once, only for the right people, and only inside the
// company it was started for; the last test sends a task through the real queue.
import type { PermissionKey } from '@hrflow/shared';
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
import { CheckInReminderJob } from '../src/jobs/check-in-reminder.job.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { LeaveCarryOverJob } from '../src/jobs/leave-carry-over.job.js';
import { MonthlyReportJob } from '../src/jobs/monthly-report.job.js';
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

const MONDAY_0852 = new Date('2026-12-14T06:52:00Z');
const MONDAY_0915 = new Date('2026-12-14T07:15:00Z');
const FRIDAY_0852 = new Date('2026-12-18T06:52:00Z');
const NEW_YEAR = new Date('2027-01-01T05:00:00Z');
const CREATED = new Date('2026-01-01T10:00:00Z');

let testApp: TestApp;
let company: SignedInCompany;
let companyId: string;
let employee: SignedInPerson;
let now: MockInstance<Clock['now']>;

type JobClass = typeof CheckInReminderJob | typeof MonthlyReportJob | typeof LeaveCarryOverJob;
const run = (job: JobClass, at: Date) => {
  now.mockReturnValue(at);
  return runWithRequestContext({ companyId }, () =>
    testApp.app.get<{ run(): Promise<void> }>(job).run(),
  );
};
const recipientsOf = async (messageKey: string) =>
  (await testApp.prisma.notification.findMany({ where: { companyId, messageKey } }))
    .map((row) => row.recipientId)
    .sort();

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now');
});
beforeEach(async () => {
  company = await signUpCompany(testApp, { companyName: 'Jobs' });
  companyId = company.session.user.company.id;
  employee = await addPerson(testApp, company, 'employee');
  await testApp.prisma.company.update({ where: { id: companyId }, data: { createdAt: CREATED } });
  await testApp.prisma.user.updateMany({ where: { companyId }, data: { joinedOn: CREATED } });
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('check-in reminder', () => {
  it('reminds once, and skips people who checked in or are on leave', async () => {
    const present = await addPerson(testApp, company, 'employee');
    const onLeave = await addPerson(testApp, company, 'employee');
    const workDate = new Date('2026-12-14T00:00:00Z');
    await testApp.prisma.attendance.create({
      data: { companyId, userId: present.id, workDate, status: 'present', checkInAt: MONDAY_0852 },
    });
    const leaveType = await testApp.prisma.leaveType.findFirstOrThrow({ where: { companyId } });
    await testApp.prisma.leaveRequest.create({
      data: {
        companyId,
        code: 'R-1',
        userId: onLeave.id,
        leaveTypeId: leaveType.id,
        startDate: workDate,
        endDate: workDate,
        workingDays: 1,
        reason: 'x',
        status: 'approved',
      },
    });
    await Promise.all([run(CheckInReminderJob, MONDAY_0852), run(CheckInReminderJob, MONDAY_0852)]);
    await run(CheckInReminderJob, MONDAY_0852);
    const expected = [employee.id, adminOf(company).id].sort();
    expect(await recipientsOf('attendance.checkInReminder')).toEqual(expected);
    const row = await testApp.prisma.notification.findFirstOrThrow({ where: { companyId } });
    expect(row.params).toEqual({ deadline: '09:15' });
  });

  it('stays quiet on weekends, after the grace period and for people without att.self', async () => {
    await run(CheckInReminderJob, FRIDAY_0852);
    await run(CheckInReminderJob, MONDAY_0915);
    expect(await recipientsOf('attendance.checkInReminder')).toEqual([]);
    const permissions: PermissionKey[] = ['lv.req'];
    await setRolePermissions(testApp, company, 'employee', permissions);
    await run(CheckInReminderJob, MONDAY_0852);
    expect(await recipientsOf('attendance.checkInReminder')).toEqual([adminOf(company).id]);
  });
});

describe('monthly report', () => {
  it('reports last month once to everyone with rp.view', async () => {
    const manager = await addPerson(testApp, company, 'manager');
    await Promise.all([run(MonthlyReportJob, MONDAY_0852), run(MonthlyReportJob, MONDAY_0852)]);
    const expected = [manager.id, adminOf(company).id].sort();
    expect(await recipientsOf('reports.monthlyReady')).toEqual(expected);
    const mark = await testApp.prisma.auditLog.findFirstOrThrow({
      where: { companyId, action: 'report.monthly_generated' },
    });
    expect(mark).toMatchObject({ entityId: '2026-11', actorId: null, after: { absenceRate: 100 } });
  });

  it('has nothing to report for a company created this month', async () => {
    await testApp.prisma.company.update({
      where: { id: companyId },
      data: { createdAt: MONDAY_0852 },
    });
    await run(MonthlyReportJob, MONDAY_0852);
    expect(await recipientsOf('reports.monthlyReady')).toEqual([]);
  });
});

describe('leave carry-over', () => {
  const annualOf = (year: number) =>
    testApp.prisma.leaveBalance.findFirst({
      where: { userId: employee.id, year, leaveType: { key: 'annual' } },
    });
  async function useDays(usedDays: number) {
    const type = await testApp.prisma.leaveType.findFirstOrThrow({
      where: { companyId, key: 'annual' },
    });
    await testApp.prisma.leaveBalance.create({
      data: {
        companyId,
        userId: employee.id,
        leaveTypeId: type.id,
        year: 2026,
        allowanceDays: 21,
        usedDays,
      },
    });
  }

  it.each([
    [10, 5],
    [18, 3],
  ])('after %i used days carries %i into the new year, once', async (used, carried) => {
    await useDays(used);
    await Promise.all([run(LeaveCarryOverJob, NEW_YEAR), run(LeaveCarryOverJob, NEW_YEAR)]);
    expect(await annualOf(2027)).toMatchObject({ allowanceDays: 21, carriedOverDays: carried });
    const marks = await testApp.prisma.auditLog.count({
      where: { companyId, action: 'leave.carried_over' },
    });
    expect(marks).toBe(1);
  });

  it('carries nothing when the switch is off or every day was used', async () => {
    await useDays(21);
    await run(LeaveCarryOverJob, NEW_YEAR);
    expect(await annualOf(2027)).toBeNull();
    const second = await signUpCompany(testApp, { companyName: 'Jobs off' });
    companyId = second.session.user.company.id;
    await testApp.prisma.company.update({
      where: { id: companyId },
      data: { createdAt: CREATED, carryOverEnabled: false },
    });
    await run(LeaveCarryOverJob, NEW_YEAR);
    const rows = await testApp.prisma.leaveBalance.count({ where: { companyId, year: 2027 } });
    expect(rows).toBe(0);
  });
});

describe('the queue', () => {
  it('runs a task through Redis inside the company it names, and nowhere else', async () => {
    const quiet = await signUpCompany(testApp, { companyName: 'Jobs quiet' });
    now.mockReturnValue(MONDAY_0852);
    const jobs = testApp.app.get(JobsService);
    jobs.start();
    await jobs.enqueue('check-in-reminder', [companyId]);
    await vi.waitFor(
      async () => {
        expect(await recipientsOf('attendance.checkInReminder')).toHaveLength(2);
      },
      { timeout: 10_000 },
    );
    const elsewhere = await testApp.prisma.notification.count({
      where: { companyId: quiet.session.user.company.id },
    });
    expect(elsewhere).toBe(0);
  });
});
