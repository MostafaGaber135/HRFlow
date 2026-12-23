// The server's checks before a leave request may be saved or submitted: the shared leave rules (leave-rules.ts,
// based on Law 14 of 2025) with numbers from the company policy, the person's account and usage; no overlap with
// another request; and the document some types need.
import {
  findLeaveProblem,
  isoDateInTimeZone,
  leaveYearOf,
  needsDocument,
  splitLeaveDays,
  type LeavePeriod,
  type LeaveTypeKey,
  type LeaveYearDays,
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

/** Returns the days the request takes in each leave year, or throws the first rule it breaks. */
export async function checkRequest(
  tx: TenantTransaction,
  userId: string,
  type: LeaveTypeKey,
  period: LeavePeriod,
  now: Date,
): Promise<LeaveYearDays[]> {
  const [{ calendar, timeZone }, setup, person, usage] = await Promise.all([
    loadAttendancePolicy(tx),
    loadLeaveSetup(tx),
    loadLeavePerson(tx, userId),
    loadUsage(tx, userId),
  ]);
  const { policy } = setup;
  const today = isoDateInTimeZone(now, timeZone);
  // Nothing beyond the end of the next leave year, as on the form's calendar.
  const last = currentLeaveYear(setup, today) + 1;
  if (leaveYearOf(period.from, policy.leaveYearStartMonth) > last)
    throw new ApiException('VALIDATION_FAILED', { from: 'too_big' });
  if (leaveYearOf(period.to, policy.leaveYearStartMonth) > last)
    throw new ApiException('VALIDATION_FAILED', { to: 'too_big' });
  const { ledger: annual } = await loadAnnualAccount(tx, userId, setup, person, last);
  const context = { today, calendar, policy, person, annual, usage };
  const problem = findLeaveProblem(type, period, context);
  if (problem) throw new ApiException(problem);
  return splitLeaveDays(type, period, calendar, policy.leaveYearStartMonth);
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
