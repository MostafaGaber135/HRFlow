// The server's checks before a leave request may be saved or submitted: the shared leave rules (leave-rules.ts,
// based on Law 14 of 2025) with numbers from the company policy, the person's account and usage; no overlap with
// another request; and the document some types need.
import {
  findLeaveProblem,
  isoDateInTimeZone,
  leaveDays,
  leaveYearOf,
  needsDocument,
  type LeavePeriod,
  type LeaveTypeKey,
} from '@hrflow/shared';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { asDbDate } from '../attendance/day-status.js';
import { ApiException } from '../common/api-exception.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import {
  currentLeaveYear,
  loadAnnualAccount,
  loadLeavePerson,
  loadLeaveSetup,
  loadUsage,
} from './leave-account.js';

export { asDbDate };

/** Serialises one person's submissions and approvals, so two at once cannot claim the same days. */
export async function lockPerson(tx: TenantTransaction, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/** Returns the days the request takes, or throws the first rule it breaks. */
export async function checkRequest(
  tx: TenantTransaction,
  userId: string,
  type: LeaveTypeKey,
  period: LeavePeriod,
  now: Date,
): Promise<number> {
  const [calendarPolicy, setup, person] = await Promise.all([
    loadAttendancePolicy(tx),
    loadLeaveSetup(tx),
    loadLeavePerson(tx, userId),
  ]);
  const today = isoDateInTimeZone(now, calendarPolicy.timeZone);
  const year = leaveYearOf(period.from, setup.policy.leaveYearStartMonth);
  if (year > currentLeaveYear(setup, today) + 1)
    throw new ApiException('VALIDATION_FAILED', { from: 'too_big' });
  const [{ account }, usage] = await Promise.all([
    loadAnnualAccount(tx, userId, setup, person, year),
    loadUsage(tx, userId, setup, year),
  ]);
  const problem = findLeaveProblem(type, period, {
    today,
    calendar: calendarPolicy.calendar,
    policy: setup.policy,
    person,
    annualAvailable: account.available,
    usage,
  });
  if (problem) throw new ApiException(problem);
  return leaveDays(type, period, calendarPolicy.calendar);
}

/** Pending and approved requests hold their days; drafts and rejected ones do not. */
export async function checkOverlap(
  tx: TenantTransaction,
  userId: string,
  { from, to }: LeavePeriod,
): Promise<void> {
  const overlapping = await tx.leaveRequest.count({
    where: {
      userId,
      status: { in: ['pending', 'approved'] },
      startDate: { lte: asDbDate(to) },
      endDate: { gte: asDbDate(from) },
    },
  });
  if (overlapping > 0) throw new ApiException('LEAVE_OVERLAP');
}

/** Sick, maternity and exam leave need their document before they are sent. */
export function checkDocument(type: LeaveTypeKey, attached: boolean): void {
  if (needsDocument(type) && !attached) throw new ApiException('ATTACHMENT_REQUIRED');
}

/** A file is welcome when the company takes files, and always on a type that needs a document. */
export function fileAllowed(type: LeaveTypeKey, attachmentsAllowed: boolean): boolean {
  return attachmentsAllowed || needsDocument(type);
}
