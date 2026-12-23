// The stored days of a request: one row per leave year it touches, adding up to its workingDays. Every write goes
// through saveLeaveDays, so the total and the rows never disagree.
import {
  leaveTypeKeySchema,
  splitLeaveDays,
  totalDays,
  usesAnnualBalance,
  type LeavePeriod,
  type LeaveTypeKey,
  type LeaveYearDays,
} from '@hrflow/shared';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { toIsoDate } from '../attendance/day-status.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { chargeAnnual, loadLeaveSetup } from './leave-account.js';

/** Counts any request on the company's calendar as it is now. */
export async function loadDayCounter(
  db: TenantTransaction,
): Promise<(type: LeaveTypeKey, period: LeavePeriod) => LeaveYearDays[]> {
  const [{ calendar }, { policy }] = await Promise.all([
    loadAttendancePolicy(db),
    loadLeaveSetup(db),
  ]);
  return (type, period) => splitLeaveDays(type, period, calendar, policy.leaveYearStartMonth);
}

export async function saveLeaveDays(
  tx: TenantTransaction,
  requestId: string,
  parts: readonly LeaveYearDays[],
): Promise<void> {
  const companyId = requireCompanyId();
  await tx.leaveRequestYear.deleteMany({ where: { requestId } });
  await tx.leaveRequestYear.createMany({
    data: parts.map(({ year, days }) => ({ companyId, requestId, year, days })),
  });
  await tx.leaveRequest.updateMany({
    where: { id: requestId },
    data: { workingDays: totalDays(parts) },
  });
}

interface CountedRequest {
  id: string;
  userId: string;
  startDate: Date;
  endDate: Date;
  leaveType: { key: string };
}

/**
 * Counts the request's days again and charges annual and casual leave to each leave year they fall in. Runs when it
 * is approved; the caller holds the company's and the person's lock.
 */
export async function chargeApproved(
  tx: TenantTransaction,
  request: CountedRequest,
): Promise<void> {
  const type = leaveTypeKeySchema.parse(request.leaveType.key);
  const count = await loadDayCounter(tx);
  const parts = count(type, {
    from: toIsoDate(request.startDate),
    to: toIsoDate(request.endDate),
  });
  await saveLeaveDays(tx, request.id, parts);
  if (usesAnnualBalance(type)) await chargeAnnual(tx, request.userId, parts);
}
