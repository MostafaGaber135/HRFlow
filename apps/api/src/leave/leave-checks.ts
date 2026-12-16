// The server's checks before a leave request may be saved or submitted: the shared period rules against today,
// the company calendar and the balance; no overlap with another request; and the required attachment.
import {
  countWorkingDays,
  findLeavePeriodProblem,
  isoDateInTimeZone,
  needsAttachment,
  yearOf,
  type LeavePeriod,
} from '@hrflow/shared';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { ApiException } from '../common/api-exception.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { loadBalances } from './leave-balances.js';

export const asDbDate = (date: string) => new Date(`${date}T00:00:00Z`);

/** Serialises one person's submissions, so two sent together cannot claim the same days. */
export async function lockPerson(tx: TenantTransaction, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/** Returns the working days in the period, or throws the first rule it breaks. */
export async function checkPeriod(
  tx: TenantTransaction,
  userId: string,
  type: string,
  period: LeavePeriod,
  now: Date,
): Promise<number> {
  const policy = await loadAttendancePolicy(tx);
  const today = isoDateInTimeZone(now, policy.timeZone);
  const year = yearOf(period.from);
  if (year > yearOf(today) + 1) throw new ApiException('VALIDATION_FAILED', { from: 'too_big' });
  const balances = await loadBalances(tx, userId, [year]);
  const problem = findLeavePeriodProblem(period, {
    today,
    calendar: policy.calendar,
    remainingDays: balances.find((balance) => balance.type === type)?.remainingDays ?? null,
  });
  if (problem) throw new ApiException(problem);
  return countWorkingDays(period.from, period.to, policy.calendar);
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

export function checkAttachmentRule(
  leaveType: { requiresAttachment: boolean; company: { attachmentsAllowed: boolean } },
  workingDays: number,
  attached: boolean,
): void {
  // A company that takes no files cannot ask for one.
  const required = leaveType.requiresAttachment && leaveType.company.attachmentsAllowed;
  if (needsAttachment(required, workingDays) && !attached)
    throw new ApiException('ATTACHMENT_REQUIRED');
}
