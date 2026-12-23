// A person's leave as the rules see it (Law 14 of 2025, pending legal review): the annual account across leave
// years, what each type has used, and the Art. 125 reminders. Annual and casual leave are charged to the annual
// LeaveBalance row of the leave year each day falls in; other types are counted from the requests themselves.
import {
  annualEntitlement,
  genderSchema,
  HOME_BALANCE_TYPES,
  LEAVE_TYPE_KEYS,
  leaveAccount,
  leaveWarnings,
  leaveYearOf,
  normalizeLeavePolicy,
  daysOfYear,
  ledgerCovers,
  totalDays,
  type AnnualEntitlement,
  type AnnualLedger,
  type EntitlementPerson,
  type Gender,
  type LeaveAccount,
  type LeaveBalanceSummary,
  type LeavePolicy,
  type LeaveTypeKey,
  type LeaveUsage,
  type LeaveWarning,
  type LeaveYearDays,
} from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { toIsoDate } from '../attendance/day-status.js';

/** The annual balance row is where annual and casual days are charged. */
const ANNUAL = 'annual';
const HOLDING = ['pending', 'approved'] as const;

export interface LeaveSetup {
  policy: LeavePolicy;
  /** First leave year of the three-year account. */
  startYear: number;
  timeZone: string;
}

export interface LeavePerson extends EntitlementPerson {
  gender: Gender | null;
}

export async function loadLeaveSetup(db: TenantTransaction): Promise<LeaveSetup> {
  const company = await db.company.findFirstOrThrow({
    select: { leavePolicy: true, leaveAccountStartYear: true, timeZone: true },
  });
  return {
    policy: normalizeLeavePolicy(company.leavePolicy),
    startYear: company.leaveAccountStartYear,
    timeZone: company.timeZone,
  };
}

export async function loadLeavePerson(db: TenantTransaction, userId: string): Promise<LeavePerson> {
  const user = await db.user.findFirst({
    where: { id: userId },
    select: {
      joinedOn: true,
      birthDate: true,
      gender: true,
      hasDisability: true,
      hardshipWork: true,
      priorServiceMonths: true,
    },
  });
  if (!user) throw new ApiException('NOT_FOUND');
  return {
    joinedOn: toIsoDate(user.joinedOn),
    birthDate: user.birthDate ? toIsoDate(user.birthDate) : null,
    gender: user.gender ? genderSchema.parse(user.gender) : null,
    disability: user.hasDisability,
    hardship: user.hardshipWork,
    priorServiceMonths: user.priorServiceMonths,
  };
}

export interface AnnualYear {
  year: number;
  entitlement: AnnualEntitlement;
  /** The year's days before the switch, kept as a floor (acquired rights). */
  floorDays: number;
  carriedOverDays: number;
  adjustedDays: number;
  usedDays: number;
}

export interface AnnualAccount {
  account: LeaveAccount;
  years: AnnualYear[];
  /** The same years as the shared rules read them. */
  ledger: AnnualLedger;
}

/** What a leave year adds: the entitlement (never below the year's balance before the switch), plus HR's changes. */
function creditOf(entry: AnnualYear): number {
  return (
    Math.max(entry.entitlement.days, entry.floorDays) + entry.carriedOverDays + entry.adjustedDays
  );
}

function ledgerOf(
  years: readonly AnnualYear[],
  setup: LeaveSetup,
  firstYear: number,
): AnnualLedger {
  return {
    years: years.map((entry) => ({
      year: entry.year,
      credit: creditOf(entry),
      used: entry.usedDays,
    })),
    firstYear,
    settleWithinYears: setup.policy.settleWithinYears,
  };
}

/** The annual account as of leave year `year`, from the account's first year on (or `earliest`, when that is older). */
export async function loadAnnualAccount(
  db: TenantTransaction,
  userId: string,
  setup: LeaveSetup,
  person: LeavePerson,
  year: number,
  earliest = year,
): Promise<AnnualAccount> {
  const from = Math.min(setup.startYear, earliest);
  const where = { userId, year: { gte: from, lte: year } };
  const [rows, adjustments] = await Promise.all([
    db.leaveBalance.findMany({
      where: { ...where, leaveType: { key: ANNUAL } },
      select: { year: true, allowanceDays: true, carriedOverDays: true, usedDays: true },
    }),
    db.leaveAdjustment.groupBy({ by: ['year'], where, _sum: { days: true } }),
  ]);
  const years: AnnualYear[] = [];
  for (let leaveYear = from; leaveYear <= year; leaveYear += 1) {
    const row = rows.find((candidate) => candidate.year === leaveYear);
    years.push({
      year: leaveYear,
      entitlement: annualEntitlement(person, setup.policy, leaveYear),
      floorDays: row?.allowanceDays ?? 0,
      carriedOverDays: row?.carriedOverDays ?? 0,
      adjustedDays: adjustments.find((entry) => entry.year === leaveYear)?._sum.days ?? 0,
      usedDays: row?.usedDays ?? 0,
    });
  }
  const ledger = ledgerOf(years, setup, from);
  const account = leaveAccount(ledger.years, year, ledger.settleWithinYears, from);
  return { account, years, ledger };
}

/**
 * Charges approved annual or casual days to the annual row of each leave year they fall in. The caller holds the
 * person's row lock, so two approvals can never spend the same days.
 */
export async function chargeAnnual(
  tx: TenantTransaction,
  userId: string,
  parts: readonly LeaveYearDays[],
): Promise<void> {
  if (parts.length === 0) return;
  const setup = await loadLeaveSetup(tx);
  const person = await loadLeavePerson(tx, userId);
  const last = Math.max(...parts.map(({ year }) => year));
  const first = Math.min(...parts.map(({ year }) => year));
  // One year further, so days a later year already holds are not spent twice.
  const { ledger } = await loadAnnualAccount(tx, userId, setup, person, last + 1, first);
  if (!ledgerCovers(ledger, parts)) throw new ApiException('INSUFFICIENT_BALANCE');
  await addUsedDays(tx, userId, parts);
}

/** Adds to (or, with negative days, gives back to) the annual balance of each leave year. */
export async function addUsedDays(
  tx: TenantTransaction,
  userId: string,
  parts: readonly LeaveYearDays[],
): Promise<void> {
  const leaveType = await tx.leaveType.findFirstOrThrow({
    where: { key: ANNUAL },
    select: { id: true },
  });
  for (const { year, days } of parts) {
    const key = { userId, leaveTypeId: leaveType.id, year };
    await tx.leaveBalance.upsert({
      where: { userId_leaveTypeId_year: key },
      create: { companyId: requireCompanyId(), ...key, allowanceDays: 0, usedDays: days },
      update: { usedDays: { increment: days } },
    });
  }
}

interface TypeDays extends LeaveYearDays {
  key: string;
  /** The whole request, whichever leave years it touches. */
  requestDays: number;
}

/** The days of the person's requests by type and leave year; one leave year, or all of them. */
async function requestDays(
  db: TenantTransaction,
  userId: string,
  statuses: readonly ('pending' | 'approved')[],
  year?: number,
): Promise<TypeDays[]> {
  const rows = await db.leaveRequestYear.findMany({
    where: { request: { userId, status: { in: [...statuses] } }, ...(year ? { year } : {}) },
    select: {
      year: true,
      days: true,
      request: { select: { workingDays: true, leaveType: { select: { key: true } } } },
    },
  });
  return rows.map(({ year: leaveYear, days, request }) => ({
    key: request.leaveType.key,
    year: leaveYear,
    days,
    requestDays: request.workingDays,
  }));
}

const sumOf = (rows: readonly TypeDays[], key: string) =>
  totalDays(rows.filter((row) => row.key === key));

/** What the "at most N times" and the casual-per-year rules count; pending requests count too. */
export async function loadUsage(db: TenantTransaction, userId: string): Promise<LeaveUsage> {
  const [held, times] = await Promise.all([
    requestDays(db, userId, HOLDING),
    db.leaveRequest.groupBy({
      by: ['leaveTypeId'],
      where: {
        userId,
        status: { in: [...HOLDING] },
        leaveType: { key: { in: ['childbirth', 'hajj', 'maternity'] } },
      },
      _count: { _all: true },
    }),
  ]);
  const types = await db.leaveType.findMany({
    where: { id: { in: times.map((entry) => entry.leaveTypeId) } },
    select: { id: true, key: true },
  });
  const timesOf = (key: string) => {
    const type = types.find((candidate) => candidate.key === key);
    return times.find((entry) => entry.leaveTypeId === type?.id)?._count._all ?? 0;
  };
  const casual = held.filter((row) => row.key === 'casual');
  return {
    casualDays: [...new Set(casual.map((row) => row.year))]
      .sort((a, b) => a - b)
      .map((year) => ({ year, days: daysOfYear(casual, year) })),
    childbirthTimes: timesOf('childbirth'),
    hajjTimes: timesOf('hajj'),
    maternityTimes: timesOf('maternity'),
  };
}

export interface YearPicture {
  year: number;
  balances: LeaveBalanceSummary[];
  account: AnnualAccount;
  usage: LeaveUsage;
}

/** Every type's balance in one leave year, as the home screen and the request form show them. */
export async function loadYearPicture(
  db: TenantTransaction,
  userId: string,
  setup: LeaveSetup,
  person: LeavePerson,
  year: number,
): Promise<YearPicture> {
  const [account, usage, approved] = await Promise.all([
    loadAnnualAccount(db, userId, setup, person, year),
    loadUsage(db, userId),
    requestDays(db, userId, ['approved'], year),
  ]);
  const usedAnnual = account.years.at(-1)?.usedDays ?? 0;
  const available = account.account.available;
  const casualLeft = setup.policy.casual.maxDaysPerYear - daysOfYear(usage.casualDays, year);
  const balanceOf = (type: LeaveTypeKey): LeaveBalanceSummary => {
    if (type === ANNUAL)
      return {
        type,
        totalDays: Math.max(0, available + usedAnnual),
        usedDays: usedAnnual,
        remainingDays: available,
      };
    if (type === 'casual')
      return {
        type,
        totalDays: setup.policy.casual.maxDaysPerYear,
        usedDays: sumOf(approved, 'casual'),
        // Over its own cap shows as over; otherwise it is what the annual balance still allows.
        remainingDays: casualLeft < 0 ? casualLeft : Math.max(0, Math.min(casualLeft, available)),
      };
    return { type, totalDays: null, usedDays: sumOf(approved, type), remainingDays: null };
  };
  return { year, balances: LEAVE_TYPE_KEYS.map(balanceOf), account, usage };
}

/** The leave year today falls in, in the company's time zone. */
export function currentLeaveYear(setup: LeaveSetup, today: string): number {
  return leaveYearOf(today, setup.policy.leaveYearStartMonth);
}

/** Art. 125 reminders for the leave year: they never block anything. */
export async function loadWarnings(
  db: TenantTransaction,
  userId: string,
  picture: YearPicture,
): Promise<LeaveWarning[]> {
  const approved = await requestDays(db, userId, ['approved'], picture.year);
  const annual = approved.filter((row) => row.key === ANNUAL);
  return leaveWarnings({
    takenDays: sumOf(approved, ANNUAL) + sumOf(approved, 'casual'),
    longestBlock: Math.max(0, ...annual.map((row) => row.requestDays)),
    entitlementDays: picture.account.years.at(-1)?.entitlement.days ?? 0,
    toSettle: picture.account.account.toSettle,
  });
}

/** The home screen shows these three. */
export function homeBalances(picture: YearPicture): LeaveBalanceSummary[] {
  return HOME_BALANCE_TYPES.map(
    (type) => picture.balances.find((balance) => balance.type === type) as LeaveBalanceSummary,
  );
}
