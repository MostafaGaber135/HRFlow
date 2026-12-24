// Pending leave that waits too long: the approver is reminded once after two days and once on the day before it
// starts; when it starts undecided, the Company Admins are told. Nothing is decided here, and nobody's pay changes.
import { Injectable } from '@nestjs/common';
import { addDays, isoDateInTimeZone, type IsoDate } from '@hrflow/shared';
import { toIsoDate } from '../attendance/day-status.js';
import { Clock } from '../common/clock.js';
import { loadApproverRoutes } from '../leave/leave-approver.js';
import { LEAVE_ENTITY, notifyAboutLeave } from '../leave/leave-events.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';

const CHECK_EVERY_MINUTES = 60;
const WAITING_DAYS = 2;
/** The mark that a reminder was sent; not a listed action, so the activity log never shows it. */
const MARK = 'leave_reminder.';

type Reminder = 'leave.reminderWaiting' | 'leave.reminderStarting' | 'leave.startedUndecided';

const PENDING_SELECT = {
  id: true,
  code: true,
  userId: true,
  startDate: true,
  submittedAt: true,
  leaveType: { select: { key: true } },
} as const;

/** What is due today. One that has started is past reminding its approver. */
export function dueReminders(from: IsoDate, sentOn: IsoDate, today: IsoDate): Reminder[] {
  // Leave sent on its first day (or after it) gives the approver until the next day.
  const undecidedFrom = sentOn >= from ? addDays(sentOn, 1) : from;
  if (today >= undecidedFrom) return ['leave.startedUndecided'];
  return [
    ...(today >= addDays(sentOn, WAITING_DAYS) ? ['leave.reminderWaiting' as const] : []),
    // Sent today for tomorrow: the approver has only just heard of it.
    ...(today === addDays(from, -1) && sentOn < today ? ['leave.reminderStarting' as const] : []),
  ];
}

@Injectable()
export class LeaveRemindersJob implements CompanyJob {
  readonly name = 'leave-reminders';
  readonly everyMilliseconds = minutes(CHECK_EVERY_MINUTES);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async run(): Promise<void> {
    await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      await this.remind(tx);
    });
  }

  private async remind(tx: TenantTransaction): Promise<void> {
    const now = this.clock.now();
    const { timeZone } = await tx.company.findFirstOrThrow({ select: { timeZone: true } });
    const today = isoDateInTimeZone(now, timeZone);
    const pending = await tx.leaveRequest.findMany({
      where: { status: 'pending' },
      select: PENDING_SELECT,
    });
    const due = pending.flatMap((request) =>
      dueReminders(
        toIsoDate(request.startDate),
        isoDateInTimeZone(request.submittedAt ?? now, timeZone),
        today,
      ).map((messageKey) => ({ request, messageKey })),
    );
    if (due.length === 0) return;
    const [sent, routes, admins] = await Promise.all([
      tx.auditLog.findMany({
        where: {
          entityType: LEAVE_ENTITY,
          entityId: { in: due.map(({ request }) => request.id) },
          action: { startsWith: MARK },
        },
        select: { entityId: true, action: true },
      }),
      loadApproverRoutes(tx, [...new Set(due.map(({ request }) => request.userId))]),
      tx.user.findMany({
        where: { status: 'active', awaitingPassword: false, role: { key: 'admin' } },
        select: { id: true },
      }),
    ]);
    const done = new Set(sent.map(({ entityId, action }) => `${entityId}:${action}`));
    for (const { request, messageKey } of due) {
      const action = `${MARK}${messageKey}`;
      if (done.has(`${request.id}:${action}`)) continue;
      const toAdmins = messageKey === 'leave.startedUndecided';
      const approvers = routes.get(request.userId)?.ids ?? [];
      // No e-mail: these topics have none, so there is nothing to queue.
      await notifyAboutLeave(tx, {
        recipientIds: toAdmins
          ? admins.map(({ id }) => id).filter((id) => id !== request.userId)
          : approvers,
        messageKey,
        params: {
          actorId: request.userId,
          leaveType: request.leaveType.key,
          requestCode: request.code,
        },
        tone: 'warning',
        requestId: request.id,
        at: now,
      });
      await tx.auditLog.create({
        data: {
          companyId: requireCompanyId(),
          action,
          entityType: LEAVE_ENTITY,
          entityId: request.id,
          createdAt: now,
        },
      });
    }
  }
}
