// Two read-only views of the annual account built from leave-account.ts: what deciding one request does to it
// (shown to the person and the approvers), and a person's own "My balances" page.
import {
  annualLeaveFrom,
  completedMonths,
  daysOfYear,
  isoDateInTimeZone,
  leaveImpact,
  usesAnnualBalance,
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
  loadAnnualAccount,
  loadLeaveSetup,
  loadUsage,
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

type ImpactRequest = Pick<LeaveRequestDetail, 'type' | 'status' | 'years'>;

/**
 * Annual and casual requests while a draft or pending, by leave year. The annual balance only changes on approval, so
 * `before` is today's balance; casual usage already counts a pending request, so its own days are taken out first.
 */
export async function loadBalanceImpact(
  db: TenantTransaction,
  userId: string,
  { type, status, years }: ImpactRequest,
): Promise<BalanceImpact[]> {
  const undecided = status === 'draft' || status === 'pending';
  if (!usesAnnualBalance(type) || !undecided || years.length === 0) return [];
  const [setup, person, usage] = await Promise.all([
    loadLeaveSetup(db),
    loadLeavePerson(db, userId),
    loadUsage(db, userId),
  ]);
  const touched = years.map(({ year }) => year);
  const { ledger } = await loadAnnualAccount(
    db,
    userId,
    setup,
    person,
    Math.max(...touched),
    Math.min(...touched),
  );
  const own = type === 'casual' && status === 'pending' ? years : [];
  const others = usage.casualDays.map(({ year, days }) => ({
    year,
    days: Math.max(0, days - daysOfYear(own, year)),
  }));
  return leaveImpact(type, years, ledger, others, setup.policy);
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
