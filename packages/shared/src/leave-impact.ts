// What a request does to the balances it is taken from, one entry per leave year it touches. The form's preview, the
// request's page and Approvals all show this.
import type { LeaveTypeKey } from './domain.js';
import { chargeLedger, type AnnualLedger } from './leave-accumulation.js';
import { LEAVE_CATALOGUE } from './leave-catalogue.js';
import { daysOfYear, type LeaveYearDays } from './leave-days.js';
import type { LeavePolicy } from './leave-policy.js';
import type { BalanceImpact } from './leave-requests.js';

/** Annual leave, and casual leave, which is taken from it (Art. 128). */
export function usesAnnualBalance(type: LeaveTypeKey): boolean {
  return LEAVE_CATALOGUE[type].source === 'annual';
}

/** Empty for leave that uses no annual balance. `casualDays` must leave this request out. */
export function leaveImpact(
  type: LeaveTypeKey,
  parts: readonly LeaveYearDays[],
  ledger: AnnualLedger,
  casualDays: readonly LeaveYearDays[],
  policy: LeavePolicy,
): BalanceImpact[] {
  if (!usesAnnualBalance(type)) return [];
  return chargeLedger(ledger, parts).map((change) => {
    const usedBefore = daysOfYear(casualDays, change.year);
    const casual = {
      usedBefore,
      usedAfter: usedBefore + daysOfYear(parts, change.year),
      maxDaysPerYear: policy.casual.maxDaysPerYear,
    };
    return { ...change, casual: type === 'casual' ? casual : null };
  });
}
