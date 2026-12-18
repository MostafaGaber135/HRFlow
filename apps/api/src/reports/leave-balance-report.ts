// Leave balances report: each active employee's annual account for the current leave year, from the same engine
// as My balances and HR's account. It names people, so it is narrower than the attendance report: the whole
// company needs lv.all or lv.pol, a manager with lv.team sees the people who report to them, anyone else nothing.
import {
  isoDateInTimeZone,
  type LeaveBalanceReport,
  type LeaveBalanceReportQuery,
  type LeaveBalanceReportRow,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { departmentWhere } from '../common/department-filter.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import {
  currentLeaveYear,
  loadLeavePerson,
  loadLeaveSetup,
  loadYearPicture,
  type LeaveSetup,
} from '../leave/leave-account.js';

const PERSON_SELECT = {
  id: true,
  nameAr: true,
  nameEn: true,
  department: { select: { id: true, nameAr: true, nameEn: true } },
} as const;
type ReportPerson = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

/** Who the caller may see in the report. */
export function balanceScope(actor: AuthenticatedUser): Prisma.UserWhereInput {
  if (actor.permissions.has('lv.all') || actor.permissions.has('lv.pol')) return {};
  if (actor.permissions.has('lv.team')) return { managerId: actor.id };
  throw new ApiException('FORBIDDEN');
}

const named = (row: { id: string; nameAr: string; nameEn: string }) => ({
  id: row.id,
  name: { ar: row.nameAr, en: row.nameEn || row.nameAr },
});

async function rowOf(
  db: TenantTransaction,
  setup: LeaveSetup,
  year: number,
  person: ReportPerson,
): Promise<LeaveBalanceReportRow> {
  const facts = await loadLeavePerson(db, person.id);
  const picture = await loadYearPicture(db, person.id, setup, facts, year);
  const current = picture.account.years.at(-1);
  return {
    employee: named(person),
    department: person.department ? named(person.department) : null,
    joinedOn: facts.joinedOn,
    entitlementDays: current ? Math.max(current.entitlement.days, current.floorDays) : 0,
    usedDays: current?.usedDays ?? 0,
    availableDays: picture.account.account.available,
    toSettleDays: picture.account.account.toSettle,
  };
}

function totalsOf(rows: readonly LeaveBalanceReportRow[]): LeaveBalanceReport['totals'] {
  return {
    people: rows.length,
    availableDays: rows.reduce((total, row) => total + row.availableDays, 0),
    toSettleDays: rows.reduce((total, row) => total + row.toSettleDays, 0),
    toSettlePeople: rows.filter((row) => row.toSettleDays > 0).length,
  };
}

export async function loadLeaveBalanceReport(
  db: TenantTransaction,
  actor: AuthenticatedUser,
  query: LeaveBalanceReportQuery,
  now: Date,
): Promise<LeaveBalanceReport> {
  const scope = balanceScope(actor);
  const setup = await loadLeaveSetup(db);
  const year = currentLeaveYear(setup, isoDateInTimeZone(now, setup.timeZone));
  const [people, departments] = await Promise.all([
    db.user.findMany({
      where: { status: 'active', ...scope, ...departmentWhere(query.departmentId) },
      orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
      select: PERSON_SELECT,
    }),
    db.department.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, nameAr: true, nameEn: true },
    }),
  ]);
  // One person at a time: each reads a few small queries, and a company's head count is modest.
  const rows: LeaveBalanceReportRow[] = [];
  for (const person of people) rows.push(await rowOf(db, setup, year, person));
  const shown = query.toSettleOnly ? rows.filter((row) => row.toSettleDays > 0) : rows;
  return {
    year,
    settleWithinYears: setup.policy.settleWithinYears,
    departments: departments.map(named),
    rows: shown,
    totals: totalsOf(shown),
  };
}
