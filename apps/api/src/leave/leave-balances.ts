// Leave balances per person, type and year. A year nobody has used yet has no row: it counts as the type's
// full yearly allowance, and the row is created by the first approval that charges it.
import { leaveTypeKeySchema, type LeaveYearBalance } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

const BALANCE_SELECT = {
  id: true,
  year: true,
  allowanceDays: true,
  carriedOverDays: true,
  usedDays: true,
} as const;

/** Balances of every limited leave type for each of `years`, in the order the types were created. */
export async function loadBalances(
  db: TenantTransaction,
  userId: string,
  years: readonly number[],
): Promise<LeaveYearBalance[]> {
  const types = await db.leaveType.findMany({
    where: { yearlyAllowance: { not: null } },
    orderBy: { createdAt: 'asc' },
    select: {
      key: true,
      yearlyAllowance: true,
      balances: { where: { userId, year: { in: [...years] } }, select: BALANCE_SELECT },
    },
  });
  return types.flatMap((type) =>
    years.map((year) => {
      const row = type.balances.find((balance) => balance.year === year);
      const totalDays = row ? row.allowanceDays + row.carriedOverDays : (type.yearlyAllowance ?? 0);
      const usedDays = row?.usedDays ?? 0;
      return {
        year,
        type: leaveTypeKeySchema.parse(type.key),
        totalDays,
        usedDays,
        // A smaller allowance can leave fewer days than were already used; that reads as none left.
        remainingDays: Math.max(0, totalDays - usedDays),
      };
    }),
  );
}

interface BalanceCharge {
  userId: string;
  leaveType: { id: string; yearlyAllowance: number | null };
  year: number;
  days: number;
}

/** Adds approved days to the used balance. One conditional update, so two approvals can never overspend it. */
export async function chargeBalance(
  tx: TenantTransaction,
  { userId, leaveType, year, days }: BalanceCharge,
): Promise<void> {
  if (leaveType.yearlyAllowance === null) return;
  const key = { userId, leaveTypeId: leaveType.id, year };
  const row = await tx.leaveBalance.upsert({
    where: { userId_leaveTypeId_year: key },
    create: { companyId: requireCompanyId(), ...key, allowanceDays: leaveType.yearlyAllowance },
    update: {},
    select: BALANCE_SELECT,
  });
  const mostUsedBefore = row.allowanceDays + row.carriedOverDays - days;
  const charged = await tx.leaveBalance.updateMany({
    where: { id: row.id, usedDays: { lte: mostUsedBefore } },
    data: { usedDays: { increment: days } },
  });
  if (charged.count === 0) throw new ApiException('INSUFFICIENT_BALANCE');
}
