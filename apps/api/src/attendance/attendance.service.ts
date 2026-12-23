// The signed-in person's own attendance: today's state, check-in and check-out. Times come from the server
// clock in the company time zone; the location rule runs here, and every change is audited.
import { Injectable } from '@nestjs/common';
import {
  clockTimeInTimeZone,
  isoDateInTimeZone,
  shiftMinutes,
  type CheckInInput,
  type CheckOutInput,
  type IsoDate,
  type TodayAttendance,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { ATTENDANCE_RECORD_SELECT, toAttendanceRecord } from './attendance-mapper.js';
import { loadAttendancePolicy, type AttendancePolicy } from './attendance-policy.js';
import { checkLocation } from './check-in-rules.js';
import { classifyCheckIn, isEarlyCheckOut } from './day-classification.js';
import { asDbDate, dayOffOn } from './day-status.js';

/** Where a check-in came from, kept in the audit log next to the location result. */
export interface RequestOrigin {
  /** null for a visitor of the public demo. */
  ip: string | null;
}

const ipOf = ({ ip }: RequestOrigin) => (ip === null ? {} : { ip });

@Injectable()
export class AttendanceService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async today(actor: AuthenticatedUser): Promise<TodayAttendance> {
    const now = this.clock.now();
    const policy = await loadAttendancePolicy(this.tenant.db);
    const date = isoDateInTimeZone(now, policy.timeZone);
    const row = await this.tenant.db.attendance.findFirst({
      where: { userId: actor.id, workDate: asDbDate(date) },
      select: ATTENDANCE_RECORD_SELECT,
    });
    return {
      date,
      serverTime: now.toISOString(),
      timeZone: policy.timeZone,
      workStart: policy.workStart,
      workEnd: policy.workEnd,
      dailyTargetMinutes: shiftMinutes(policy),
      dayOff: dayOffOn(date, policy.calendar),
      office: policy.office,
      record: row ? toAttendanceRecord(row) : null,
    };
  }

  async checkIn(
    actor: AuthenticatedUser,
    input: CheckInInput,
    origin: RequestOrigin,
  ): Promise<TodayAttendance> {
    const now = this.clock.now();
    const policy = await loadAttendancePolicy(this.tenant.db);
    const location = checkLocation(input, policy.office);
    const date = isoDateInTimeZone(now, policy.timeZone);
    const arrival = classifyCheckIn(now, date, policy);
    const fields = {
      ...arrival,
      checkInAt: now,
      checkInLatitude: location.fix?.latitude ?? null,
      checkInLongitude: location.fix?.longitude ?? null,
      checkInDistanceMeters: location.distanceMeters,
    };
    try {
      await this.tenant.db.$transaction(async (tx) => {
        await this.storeCheckIn(tx, actor, date, fields);
        if (arrival.workedOnDayOff && !input.confirmDayOff)
          throw new ApiException('DAY_OFF_CONFIRMATION');
        const after = {
          ...arrival,
          checkInAt: now.toISOString(),
          distanceMeters: location.distanceMeters,
          accuracyMeters: location.fix?.accuracyMeters ?? null,
          ...ipOf(origin),
        };
        await this.audit(tx, actor, 'attendance.checked_in', date, after);
        await this.notifyManager(tx, actor, now, policy, arrival.status === 'late');
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ApiException('ALREADY_CHECKED_IN');
      throw error;
    }
    return this.today(actor);
  }

  async checkOut(
    actor: AuthenticatedUser,
    input: CheckOutInput,
    origin: RequestOrigin,
  ): Promise<TodayAttendance> {
    const now = this.clock.now();
    const policy = await loadAttendancePolicy(this.tenant.db);
    const date = isoDateInTimeZone(now, policy.timeZone);
    const leftEarly = isEarlyCheckOut(now, date, policy);
    await this.tenant.db.$transaction(async (tx) => {
      const where = { userId: actor.id, workDate: asDbDate(date), checkInAt: { not: null } };
      const open = await tx.attendance.updateMany({
        where: { ...where, checkOutAt: null },
        data: { checkOutAt: now, leftEarly },
      });
      if (open.count === 0) {
        const checkedIn = await tx.attendance.count({ where });
        throw new ApiException(checkedIn ? 'ALREADY_CHECKED_OUT' : 'NOT_CHECKED_IN');
      }
      if (leftEarly && !input.confirmEarly) throw new ApiException('EARLY_CHECKOUT_CONFIRMATION');
      await this.audit(tx, actor, 'attendance.checked_out', date, {
        checkOutAt: now.toISOString(),
        leftEarly,
        ...ipOf(origin),
      });
    });
    return this.today(actor);
  }

  /** A row may already exist without a check-in (e.g. marked absent); only an empty one is filled in. */
  private async storeCheckIn(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    date: IsoDate,
    fields: Omit<Prisma.AttendanceUncheckedCreateInput, 'companyId' | 'userId' | 'workDate'>,
  ): Promise<void> {
    const key = { userId: actor.id, workDate: asDbDate(date) };
    const existing = await tx.attendance.findFirst({ where: key, select: { checkInAt: true } });
    if (!existing) {
      await tx.attendance.create({ data: { ...key, companyId: requireCompanyId(), ...fields } });
      return;
    }
    const filled = await tx.attendance.updateMany({
      where: { ...key, checkInAt: null },
      data: fields,
    });
    if (filled.count === 0) throw new ApiException('ALREADY_CHECKED_IN');
  }

  private async notifyManager(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    now: Date,
    policy: AttendancePolicy,
    late: boolean,
  ): Promise<void> {
    const person = await tx.user.findFirst({
      where: { id: actor.id },
      select: { managerId: true },
    });
    if (!person?.managerId) return;
    await tx.notification.create({
      data: {
        companyId: requireCompanyId(),
        recipientId: person.managerId,
        messageKey: late ? 'attendance.lateCheckIn' : 'attendance.checkedIn',
        params: { actorId: actor.id, time: clockTimeInTimeZone(now, policy.timeZone) },
        tone: late ? 'warning' : 'info',
        entityType: 'Attendance',
      },
    });
  }

  private async audit(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    action: string,
    date: IsoDate,
    after: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        companyId: requireCompanyId(),
        actorId: actor.id,
        action,
        entityType: 'attendance',
        entityId: `${actor.id}:${date}`,
        after,
      },
    });
  }
}
