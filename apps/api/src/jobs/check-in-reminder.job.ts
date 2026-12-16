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
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';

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
    const recipientIds = await this.peopleToRemind(today, dayStart);
    await this.tenant.db.notification.createMany({
      data: recipientIds.map((recipientId) => ({
        companyId: requireCompanyId(),
        recipientId,
        messageKey: MESSAGE_KEY,
        params: { deadline: toClockTime(deadline) },
        createdAt: now,
      })),
    });
  }

  private async peopleToRemind(today: IsoDate, dayStart: Date): Promise<string[]> {
    const day = asDbDate(today);
    const people = await this.tenant.db.user.findMany({
      where: {
        status: 'active',
        joinedOn: { lte: day },
        role: { permissions: { some: { permissionKey: 'att.self' } } },
        attendance: { none: { workDate: day } },
        notifications: { none: { messageKey: MESSAGE_KEY, createdAt: { gte: dayStart } } },
      },
      select: { id: true },
    });
    const ids = people.map((person) => person.id);
    const leaves = await loadApprovedLeaves(this.tenant.db, ids, day, day);
    return ids.filter((id) => !leaves.has(id));
  }
}
