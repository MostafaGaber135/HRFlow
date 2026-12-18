// Two read-only views of the annual account built from leave-account.ts: what deciding one request does to it
// (shown to the person and the approvers), and a person's own "My balances" page.
import {
  annualLeaveFrom,
  completedMonths,
  isoDateInTimeZone,
  leaveYearOf,
  type BalanceImpact,
  type LeaveAccount,
  type LeaveAccountView,
  type LeaveRequestDetail,
  type MyLeaveBalances,
} from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import {
  currentLeaveYear,
  type AnnualYear,
  loadLeavePerson,
  loadLeaveSetup,
  loadYearPicture,
} from './leave-account.js';

/** One leave year as HR's account and My balances show it. */
export function toAccountYear(
  entry: AnnualYear,
  accountYears: LeaveAccount['years'],
): LeaveAccountView['years'][number] {
  const summary = accountYears.find((candidate) => candidate.year === entry.year);
  return {
    year: entry.year,
    entitlementDays: Math.max(entry.entitlement.days, entry.floorDays),
    tier: entry.entitlement.tier,
    prorated: entry.entitlement.prorated,
    carriedOverDays: entry.carriedOverDays,
    adjustedDays: entry.adjustedDays,
    usedDays: entry.usedDays,
    leftDays: summary?.left ?? 0,
    expired: summary?.expired ?? false,
  };
}

const UNDECIDED = new Set(['draft', 'pending']);

type ImpactRequest = Pick<LeaveRequestDetail, 'type' | 'status' | 'from' | 'days'>;

/**
 * Annual and casual requests while a draft or pending. The annual balance only changes on approval, so `before` is
 * today's balance; casual usage already counts a pending request, so it is taken out of `usedBefore`.
 */
export async function loadBalanceImpact(
  db: TenantTransaction,
  userId: string,
  request: ImpactRequest,
): Promise<BalanceImpact | null> {
  const charged = request.type === 'annual' || request.type === 'casual';
  if (!charged || !UNDECIDED.has(request.status)) return null;
  const [setup, person] = await Promise.all([loadLeaveSetup(db), loadLeavePerson(db, userId)]);
  const year = leaveYearOf(request.from, setup.policy.leaveYearStartMonth);
  const picture = await loadYearPicture(db, userId, setup, person, year);
  const before = picture.account.account.available;
  const pending = request.status === 'pending' ? request.days : 0;
  const usedBefore = Math.max(0, picture.usage.casualDaysThisYear - pending);
  return {
    before,
    after: before - request.days,
    casual:
      request.type === 'casual'
        ? {
            usedBefore,
            usedAfter: usedBefore + request.days,
            maxDaysPerYear: setup.policy.casual.maxDaysPerYear,
          }
        : null,
  };
}

/** The person's own account for the leave year `today` falls in; HR's adjustment notes are left out. */
export async function loadMyBalances(
  db: TenantTransaction,
  userId: string,
  now: Date,
): Promise<MyLeaveBalances> {
  const [setup, person] = await Promise.all([loadLeaveSetup(db), loadLeavePerson(db, userId)]);
  const today = isoDateInTimeZone(now, setup.timeZone);
  const year = currentLeaveYear(setup, today);
  const picture = await loadYearPicture(db, userId, setup, person, year);
  const { account, years } = picture.account;
  const casual = picture.balances.find((balance) => balance.type === 'casual');
  return {
    today,
    year,
    joinedOn: person.joinedOn,
    serviceMonths: Math.max(0, completedMonths(person.joinedOn, today)),
    annualFrom: annualLeaveFrom(person.joinedOn, setup.policy),
    tier: years.at(-1)?.entitlement.tier ?? 'none',
    account: {
      currentYear: year,
      available: account.available,
      toSettle: account.toSettle,
      overdrawn: account.overdrawn,
      years: years.map((entry) => toAccountYear(entry, account.years)),
    },
    casual: {
      maxDaysPerYear: setup.policy.casual.maxDaysPerYear,
      maxDaysPerRequest: setup.policy.casual.maxDaysPerRequest,
      usedDays: casual?.usedDays ?? 0,
    },
    balances: picture.balances,
  };
}
