// A person's leave as the rules see it (Law 14 of 2025, pending legal review): the annual account across leave
// years, what each type has used, and the Art. 125 reminders. Annual and casual leave are charged to the annual
// LeaveBalance row of the leave year they start in; other types are counted from the requests themselves.
import {
  annualEntitlement,
  genderSchema,
  HOME_BALANCE_TYPES,
  LEAVE_TYPE_KEYS,
  leaveAccount,
  leaveWarnings,
  leaveYearOf,
  leaveYearRange,
  normalizeLeavePolicy,
  type AnnualEntitlement,
  type EntitlementPerson,
  type Gender,
  type IsoDate,
  type LeaveAccount,
  type LeaveBalanceSummary,
  type LeavePolicy,
  type LeaveTypeKey,
  type LeaveUsage,
  type LeaveWarning,
} from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';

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
}

/** What a leave year adds: the entitlement (never below the year's balance before the switch), plus HR's changes. */
function creditOf(entry: AnnualYear): number {
  return (
    Math.max(entry.entitlement.days, entry.floorDays) + entry.carriedOverDays + entry.adjustedDays
  );
}

/** The annual account as of leave year `year`, from the account's first year on. */
export async function loadAnnualAccount(
  db: TenantTransaction,
  userId: string,
  setup: LeaveSetup,
  person: LeavePerson,
  year: number,
): Promise<AnnualAccount> {
  const from = Math.min(setup.startYear, year);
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
  const account = leaveAccount(
    years.map((entry) => ({ year: entry.year, credit: creditOf(entry), used: entry.usedDays })),
    year,
    setup.policy.settleWithinYears,
    from,
  );
  return { account, years };
}

/**
 * Charges approved annual or casual days to the annual row of the leave year `from` falls in. The caller holds the
 * person's row lock, so two approvals can never spend the same days.
 */
export async function chargeAnnual(
  tx: TenantTransaction,
  userId: string,
  from: IsoDate,
  days: number,
): Promise<void> {
  const setup = await loadLeaveSetup(tx);
  const person = await loadLeavePerson(tx, userId);
  const year = leaveYearOf(from, setup.policy.leaveYearStartMonth);
  const { account } = await loadAnnualAccount(tx, userId, setup, person, year);
  if (days > account.available) throw new ApiException('INSUFFICIENT_BALANCE');
  const leaveType = await tx.leaveType.findFirstOrThrow({
    where: { key: ANNUAL },
    select: { id: true },
  });
  const key = { userId, leaveTypeId: leaveType.id, year };
  await tx.leaveBalance.upsert({
    where: { userId_leaveTypeId_year: key },
    create: { companyId: requireCompanyId(), ...key, allowanceDays: 0, usedDays: days },
    update: { usedDays: { increment: days } },
  });
}

interface TypeDays {
  key: string;
  workingDays: number;
}

/** Pending and approved requests of each type starting in the leave year. */
async function daysInYear(
  db: TenantTransaction,
  userId: string,
  setup: LeaveSetup,
  year: number,
  statuses: readonly ('pending' | 'approved')[],
): Promise<TypeDays[]> {
  const range = leaveYearRange(year, setup.policy.leaveYearStartMonth);
  const rows = await db.leaveRequest.findMany({
    where: {
      userId,
      status: { in: [...statuses] },
      startDate: { gte: asDbDate(range.start), lte: asDbDate(range.end) },
    },
    select: { workingDays: true, leaveType: { select: { key: true } } },
  });
  return rows.map((row) => ({ key: row.leaveType.key, workingDays: row.workingDays }));
}

const sumOf = (rows: TypeDays[], key: string) =>
  rows.filter((row) => row.key === key).reduce((total, row) => total + row.workingDays, 0);

/** What the "at most N times" and the casual-per-year rules count; pending requests count too. */
export async function loadUsage(
  db: TenantTransaction,
  userId: string,
  setup: LeaveSetup,
  year: number,
): Promise<LeaveUsage> {
  const [inYear, times] = await Promise.all([
    daysInYear(db, userId, setup, year, HOLDING),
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
  return {
    casualDaysThisYear: sumOf(inYear, 'casual'),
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
    loadUsage(db, userId, setup, year),
    daysInYear(db, userId, setup, year, ['approved']),
  ]);
  const usedAnnual = account.years.at(-1)?.usedDays ?? 0;
  const available = account.account.available;
  const casualLeft = setup.policy.casual.maxDaysPerYear - usage.casualDaysThisYear;
  const balanceOf = (type: LeaveTypeKey): LeaveBalanceSummary => {
    if (type === ANNUAL)
      return {
        type,
        totalDays: available + usedAnnual,
        usedDays: usedAnnual,
        remainingDays: available,
      };
    if (type === 'casual')
      return {
        type,
        totalDays: setup.policy.casual.maxDaysPerYear,
        usedDays: sumOf(approved, 'casual'),
        remainingDays: Math.max(0, Math.min(casualLeft, available)),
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
  setup: LeaveSetup,
  picture: YearPicture,
): Promise<LeaveWarning[]> {
  const range = leaveYearRange(picture.year, setup.policy.leaveYearStartMonth);
  const approved = await db.leaveRequest.findMany({
    where: {
      userId,
      status: 'approved',
      leaveType: { key: { in: [ANNUAL, 'casual'] } },
      startDate: { gte: asDbDate(range.start), lte: asDbDate(range.end) },
    },
    select: { workingDays: true, leaveType: { select: { key: true } } },
  });
  return leaveWarnings({
    takenDays: approved.reduce((total, row) => total + row.workingDays, 0),
    longestBlock: Math.max(
      0,
      ...approved.filter((row) => row.leaveType.key === ANNUAL).map((row) => row.workingDays),
    ),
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
