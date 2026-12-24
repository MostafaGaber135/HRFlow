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
  type IsoDate,
  type LeaveAccount,
  type LeaveAccountView,
  type LeaveRequestDetail,
  type MyLeaveBalances,
  type Proration,
} from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import {
  currentLeaveYear,
  type AnnualYear,
  type LeaveSetup,
  loadLeavePerson,
  loadAnnualAccount,
  loadLeaveSetup,
  loadUsage,
  loadYearPicture,
} from './leave-account.js';

/** The numbers behind a first year's days; null when a balance from before the switch gives more than the formula. */
export function prorationOf({ entitlement, floorDays }: AnnualYear): Proration | null {
  if (!entitlement.prorated || floorDays > entitlement.days) return null;
  const { tierDays, serviceMonths: months, hardshipDays } = entitlement;
  return { tierDays, months, hardshipDays };
}

/** The first day annual leave can be taken, while it is still ahead. */
export function annualStartsOn(joinedOn: IsoDate, setup: LeaveSetup, now: Date): IsoDate | null {
  const from = annualLeaveFrom(joinedOn, setup.policy);
  return from > isoDateInTimeZone(now, setup.timeZone) ? from : null;
}

/** One leave year as HR's account and My balances show it. */
export function toAccountYear(
  entry: AnnualYear,
  account: LeaveAccount,
): LeaveAccountView['years'][number] {
  const summary = account.years.find((candidate) => candidate.year === entry.year);
  const { entitlement, floorDays } = entry;
  const current = account.years.at(-1)?.year === entry.year;
  return {
    year: entry.year,
    entitlementDays: Math.max(entitlement.days, floorDays),
    tier: entitlement.tier,
    proration: prorationOf(entry),
    carriedOverDays: entry.carriedOverDays,
    adjustedDays: entry.adjustedDays,
    usedDays: entry.usedDays,
    leftDays: (summary?.left ?? 0) - (current ? account.overdrawn : 0),
    expired: summary?.expired ?? false,
  };
}

type ImpactRequest = Pick<LeaveRequestDetail, 'type' | 'status' | 'years'>;

const isUndecided = ({ type, status, years }: ImpactRequest) =>
  usesAnnualBalance(type) && (status === 'draft' || status === 'pending') && years.length > 0;

/**
 * One person's annual and casual requests while a draft or pending, by leave year, in the order given. The annual
 * balance only changes on approval, so `before` is today's balance; casual usage already counts a pending request,
 * so its own days are taken out first.
 */
export async function loadBalanceImpacts(
  db: TenantTransaction,
  userId: string,
  requests: readonly ImpactRequest[],
): Promise<BalanceImpact[][]> {
  const touched = requests
    .filter(isUndecided)
    .flatMap(({ years }) => years.map(({ year }) => year));
  if (touched.length === 0) return requests.map(() => []);
  const [setup, person, usage] = await Promise.all([
    loadLeaveSetup(db),
    loadLeavePerson(db, userId),
    loadUsage(db, userId),
  ]);
  const last = Math.max(...touched);
  const first = Math.min(...touched);
  const { ledger } = await loadAnnualAccount(db, userId, setup, person, last, first);
  return requests.map((request) => {
    if (!isUndecided(request)) return [];
    const { type, status, years } = request;
    const own = type === 'casual' && status === 'pending' ? years : [];
    const others = usage.casualDays.map(({ year, days }) => ({
      year,
      days: Math.max(0, days - daysOfYear(own, year)),
    }));
    return leaveImpact(type, years, ledger, others, setup.policy);
  });
}

export async function loadBalanceImpact(
  db: TenantTransaction,
  userId: string,
  request: ImpactRequest,
): Promise<BalanceImpact[]> {
  const [impact = []] = await loadBalanceImpacts(db, userId, [request]);
  return impact;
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
      years: years.map((entry) => toAccountYear(entry, account)),
    },
    casual: {
      maxDaysPerYear: setup.policy.casual.maxDaysPerYear,
      maxDaysPerRequest: setup.policy.casual.maxDaysPerRequest,
      usedDays: casual?.usedDays ?? 0,
    },
    notice: setup.policy.notice,
    balances: picture.balances,
  };
}
