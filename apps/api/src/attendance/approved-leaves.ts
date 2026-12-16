// Approved leave as date ranges per person, for any period: what turns a missing attendance row into "on leave".
import type { IsoDate } from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { toIsoDate } from './day-status.js';

export interface DateRange {
  from: IsoDate;
  to: IsoDate;
}

/** Ranges that overlap [from, to], for `userIds` or, without them, everyone in the company. */
export async function loadApprovedLeaves(
  db: TenantTransaction,
  userIds: string[] | undefined,
  from: Date,
  to: Date,
): Promise<Map<string, DateRange[]>> {
  const requests = await db.leaveRequest.findMany({
    where: {
      ...(userIds ? { userId: { in: userIds } } : {}),
      status: 'approved',
      startDate: { lte: to },
      endDate: { gte: from },
    },
    select: { userId: true, startDate: true, endDate: true },
  });
  const byUser = new Map<string, DateRange[]>();
  for (const request of requests) {
    const ranges = byUser.get(request.userId) ?? [];
    ranges.push({ from: toIsoDate(request.startDate), to: toIsoDate(request.endDate) });
    byUser.set(request.userId, ranges);
  }
  return byUser;
}
