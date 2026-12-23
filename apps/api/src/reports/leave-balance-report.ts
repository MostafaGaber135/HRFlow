// Leave balances report: each active employee's annual account for the current leave year, from the same engine
// as My balances and HR's account. The whole company needs lv.all or lv.pol; a manager with lv.team sees the people
// who report to them (authorization/people-scope.ts), and anyone else nothing (the route's guard).
import {
  isoDateInTimeZone,
  type LeaveBalanceReport,
  type LeaveBalanceReportQuery,
  type LeaveBalanceReportRow,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { peopleWhere, scopeOf } from '../authorization/people-scope.js';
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
import { annualStartsOn, prorationOf } from '../leave/leave-balances.js';

const PERSON_SELECT = {
  id: true,
  nameAr: true,
  nameEn: true,
  department: { select: { id: true, nameAr: true, nameEn: true } },
} as const;
type ReportPerson = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

const named = (row: { id: string; nameAr: string; nameEn: string }) => ({
  id: row.id,
  name: { ar: row.nameAr, en: row.nameEn || row.nameAr },
});

async function rowOf(
  db: TenantTransaction,
  setup: LeaveSetup,
  year: number,
  person: ReportPerson,
  now: Date,
): Promise<LeaveBalanceReportRow> {
  const facts = await loadLeavePerson(db, person.id);
  const picture = await loadYearPicture(db, person.id, setup, facts, year);
  const current = picture.account.years.at(-1);
  return {
    employee: named(person),
    department: person.department ? named(person.department) : null,
    joinedOn: facts.joinedOn,
    entitlementDays: current ? Math.max(current.entitlement.days, current.floorDays) : 0,
    proration: current ? prorationOf(current) : null,
    annualStartsOn: annualStartsOn(facts.joinedOn, setup, now),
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
  const setup = await loadLeaveSetup(db);
  const year = currentLeaveYear(setup, isoDateInTimeZone(now, setup.timeZone));
  const [people, departments] = await Promise.all([
    db.user.findMany({
      where: {
        status: 'active',
        ...peopleWhere(actor, 'leaveBalances'),
        ...departmentWhere(query.departmentId),
      },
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
  for (const person of people) rows.push(await rowOf(db, setup, year, person, now));
  const shown = query.toSettleOnly ? rows.filter((row) => row.toSettleDays > 0) : rows;
  return {
    scope: scopeOf(actor, 'leaveBalances'),
    year,
    settleWithinYears: setup.policy.settleWithinYears,
    departments: departments.map(named),
    rows: shown,
    totals: totalsOf(shown),
  };
}
