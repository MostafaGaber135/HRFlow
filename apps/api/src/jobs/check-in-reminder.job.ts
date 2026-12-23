// "Check in before 9:15": sent once a working day, from ten minutes before work starts until the grace period
// ends, to active people who may check in, have not done so and are not on leave.
import { Injectable } from '@nestjs/common';
import {
  clockTimeInTimeZone,
  isWorkingDay,
  isoDateInTimeZone,
  minutesSinceMidnight,
  zonedTimeToUtc,
  type IsoDate,
} from '@hrflow/shared';
import { loadApprovedLeaves } from '../attendance/approved-leaves.js';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { asDbDate } from '../attendance/day-status.js';
import { Clock } from '../common/clock.js';
import type { MailTask } from '../mail/mail-task.js';
import { MailQueue } from '../mail/mail.queue.js';
import { notify } from '../notifications/notify.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';
import { lockCompany } from '../tenancy/lock-company.js';

const CHECK_EVERY_MINUTES = 5;
const REMIND_BEFORE_START_MINUTES = 10;
const MINUTES_PER_HOUR = 60;
const MESSAGE_KEY = 'attendance.checkInReminder';
const MIDNIGHT = '00:00';

function toClockTime(minutesOfDay: number): string {
  const parts = [Math.floor(minutesOfDay / MINUTES_PER_HOUR), minutesOfDay % MINUTES_PER_HOUR];
  return parts.map((part) => String(part).padStart(2, '0')).join(':');
}

@Injectable()
export class CheckInReminderJob implements CompanyJob {
  readonly name = 'check-in-reminder';
  readonly everyMilliseconds = minutes(CHECK_EVERY_MINUTES);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly mails: MailQueue,
  ) {}

  async run(): Promise<void> {
    const now = this.clock.now();
    const policy = await loadAttendancePolicy(this.tenant.db);
    const today = isoDateInTimeZone(now, policy.timeZone);
    const minute = minutesSinceMidnight(clockTimeInTimeZone(now, policy.timeZone));
    const start = minutesSinceMidnight(policy.workStart);
    const deadline = start + policy.gracePeriodMinutes;
    const tooEarly = minute < start - REMIND_BEFORE_START_MINUTES;
    if (tooEarly || minute >= deadline || !isWorkingDay(today, policy.calendar)) return;
    const dayStart = zonedTimeToUtc(today, MIDNIGHT, policy.timeZone);
    const mails = await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      return this.remind(tx, { today, dayStart, deadline: toClockTime(deadline), now });
    });
    await this.mails.addQuietly(mails);
  }

  private async remind(
    tx: TenantTransaction,
    {
      today,
      dayStart,
      deadline,
      now,
    }: { today: IsoDate; dayStart: Date; deadline: string; now: Date },
  ): Promise<MailTask[]> {
    const recipientIds = await this.peopleToRemind(tx, today, dayStart);
    return notify(tx, { recipientIds, messageKey: MESSAGE_KEY, params: { deadline }, at: now });
  }

  private async peopleToRemind(
    tx: TenantTransaction,
    today: IsoDate,
    dayStart: Date,
  ): Promise<string[]> {
    const day = asDbDate(today);
    const people = await tx.user.findMany({
      where: {
        status: 'active',
        awaitingPassword: false,
        joinedOn: { lte: day },
        role: { permissions: { some: { permissionKey: 'att.self' } } },
        attendance: { none: { workDate: day } },
        notifications: { none: { messageKey: MESSAGE_KEY, createdAt: { gte: dayStart } } },
      },
      select: { id: true },
    });
    const ids = people.map((person) => person.id);
    const leaves = await loadApprovedLeaves(tx, ids, day, day);
    return ids.filter((id) => !leaves.has(id));
  }
}
