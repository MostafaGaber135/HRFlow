// A sample person's balances the way the server builds them under Law 14 of 2025 (leave-account.ts): annual and
// casual days are charged to one annual account, casual leave is capped per year, other types have no balance.
import {
  DEFAULT_LEAVE_POLICY,
  LEAVE_TYPE_KEYS,
  type LeaveBalanceSummary,
  type LeaveTypeKey,
} from '@hrflow/shared';

type Used = Partial<Record<LeaveTypeKey, number>>;

/** `credit`: the annual days this leave year adds plus what is left from earlier years. */
export function sampleBalances(credit: number, used: Used): LeaveBalanceSummary[] {
  const annualUsed = (used.annual ?? 0) + (used.casual ?? 0);
  const available = credit - annualUsed;
  const casualUsed = used.casual ?? 0;
  const casualMax = DEFAULT_LEAVE_POLICY.casual.maxDaysPerYear;
  return LEAVE_TYPE_KEYS.map((type): LeaveBalanceSummary => {
    if (type === 'annual')
      return { type, totalDays: credit, usedDays: annualUsed, remainingDays: available };
    if (type === 'casual')
      return {
        type,
        totalDays: casualMax,
        usedDays: casualUsed,
        remainingDays: Math.max(0, Math.min(casualMax - casualUsed, available)),
      };
    return { type, totalDays: null, usedDays: used[type] ?? 0, remainingDays: null };
  });
}
