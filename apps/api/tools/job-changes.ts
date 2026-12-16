// What a job changed: notifications, carried-over days and "done" marks, compared before and after a run.
// Also removes the traces of an earlier run so that it can be watched again (--again).
import { isoDateInTimeZone, yearOf, zonedTimeToUtc } from '@hrflow/shared';
import { addDays } from '../src/attendance/day-status.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import type { JobOptions } from './job-options.js';

/** Line per row, keyed so that new and changed rows can be told apart. */
type Snapshot = Map<string, string>;

export async function takeSnapshot(prisma: PrismaService, companyId: string): Promise<Snapshot> {
  const where = { companyId };
  const [notifications, balances, marks] = await Promise.all([
    prisma.notification.findMany({ where, include: { recipient: { select: { nameEn: true } } } }),
    prisma.leaveBalance.findMany({
      where: { ...where, carriedOverDays: { gt: 0 } },
      include: { user: { select: { nameEn: true } } },
    }),
    prisma.auditLog.findMany({ where: { ...where, entityType: 'job' } }),
  ]);
  return new Map([
    ...notifications.map((row): [string, string] => [
      row.id,
      `notification → ${row.recipient.nameEn}: ${row.messageKey} ${JSON.stringify(row.params)}`,
    ]),
    ...balances.map((row): [string, string] => [
      row.id,
      `${String(row.year)} balance → ${row.user.nameEn}: ${String(row.carriedOverDays)} days carried over`,
    ]),
    ...marks.map((row): [string, string] => [
      row.id,
      `marked as done: ${row.action} ${row.entityId} ${JSON.stringify(row.after)}`,
    ]),
  ]);
}

export function describeChanges(before: Snapshot, after: Snapshot): string[] {
  return [...after].filter(([id, text]) => before.get(id) !== text).map(([, text]) => text);
}

function periodOf({ job, at, timeZone }: JobOptions): string {
  const today = isoDateInTimeZone(at, timeZone);
  if (job === 'leave-carry-over') return String(yearOf(today));
  return addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
}

const MARK_ACTION = {
  'check-in-reminder': null,
  'monthly-report': 'report.monthly_generated',
  'leave-carry-over': 'leave.carried_over',
} as const;

export async function clearMarks(prisma: PrismaService, options: JobOptions): Promise<void> {
  const action = MARK_ACTION[options.job];
  if (!action) return;
  await prisma.auditLog.deleteMany({
    where: {
      companyId: options.companyId,
      entityType: 'job',
      action,
      entityId: periodOf(options),
    },
  });
}

export async function clearPreviousRun(prisma: PrismaService, options: JobOptions): Promise<void> {
  const { job, companyId, at, timeZone } = options;
  await clearMarks(prisma, options);
  if (job === 'leave-carry-over')
    await prisma.leaveBalance.updateMany({
      where: { companyId, year: Number(periodOf(options)) },
      data: { carriedOverDays: 0 },
    });
  if (job === 'monthly-report')
    await prisma.notification.deleteMany({
      where: {
        companyId,
        messageKey: 'reports.monthlyReady',
        params: { path: ['month'], equals: periodOf(options) },
      },
    });
  if (job === 'check-in-reminder')
    await prisma.notification.deleteMany({
      where: {
        companyId,
        messageKey: 'attendance.checkInReminder',
        createdAt: { gte: zonedTimeToUtc(isoDateInTimeZone(at, timeZone), '00:00', timeZone) },
      },
    });
}
