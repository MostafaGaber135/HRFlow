// After holidays were added, moved or deleted: the check-ins already stored on those dates are classified again, so a
// day that became a holiday is no longer late, and one that stopped being a holiday is no longer "worked on a day
// off". The times never change, and every record that does is audited.
import { isDeepStrictEqual } from 'node:util';
import type { IsoDate } from '@hrflow/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { loadAttendancePolicy } from './attendance-policy.js';
import { classifyCheckIn, isEarlyCheckOut } from './day-classification.js';
import { asDbDate, toIsoDate } from './day-status.js';

const RECORD_SELECT = {
  id: true,
  userId: true,
  workDate: true,
  checkInAt: true,
  checkOutAt: true,
  status: true,
  minutesLate: true,
  workedOnDayOff: true,
  leftEarly: true,
} as const satisfies Prisma.AttendanceSelect;

export async function reflagAttendance(
  tx: TenantTransaction,
  dates: readonly IsoDate[],
  { actorId, at }: { actorId: string; at: Date },
): Promise<void> {
  if (dates.length === 0) return;
  const records = await tx.attendance.findMany({
    where: { workDate: { in: dates.map(asDbDate) }, checkInAt: { not: null } },
    orderBy: { id: 'asc' },
    select: RECORD_SELECT,
  });
  if (records.length === 0) return;
  const policy = await loadAttendancePolicy(tx);
  for (const { id, userId, workDate, checkInAt, checkOutAt, ...before } of records) {
    if (!checkInAt) continue;
    const date = toIsoDate(workDate);
    const after = {
      ...classifyCheckIn(checkInAt, date, policy),
      leftEarly: checkOutAt !== null && isEarlyCheckOut(checkOutAt, date, policy),
    };
    if (isDeepStrictEqual(after, before)) continue;
    await tx.attendance.update({ where: { id }, data: after });
    await tx.auditLog.create({
      data: {
        companyId: requireCompanyId(),
        actorId,
        action: 'attendance.reflagged',
        entityType: 'attendance',
        entityId: `${userId}:${date}`,
        before,
        after,
        createdAt: at,
      },
    });
  }
}
