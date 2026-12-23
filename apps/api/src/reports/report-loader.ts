// Loads the facts of an attendance report for one period and department through the tenant client. Also used by
// the monthly report job, which runs inside the company's own context.
import { NO_DEPARTMENT, type DepartmentFilter } from '@hrflow/shared';
import { departmentWhere } from '../common/department-filter.js';
import {
  isWorkingDay,
  listDatesInRange,
  type AttendanceReport,
  type IsoDate,
} from '@hrflow/shared';
import { loadApprovedLeaves } from '../attendance/approved-leaves.js';
import type { AttendancePolicy } from '../attendance/attendance-policy.js';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';
import { trackingStart } from '../attendance/tracking-start.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { buildAttendanceReport, type ReportFacts } from './attendance-report.js';

export interface ReportPeriod {
  from: IsoDate;
  to: IsoDate;
  /** The last day that counts: today joins only once the working day is over. */
  lastFinishedDay: IsoDate;
  policy: Pick<AttendancePolicy, 'calendar' | 'timeZone' | 'companyCreatedOn'>;
}

/** Everyone, or the people who report to one manager. */
export type ReportPeople = { managerId?: string };

/** Invited people have not started using HRFlow yet, so their days are not counted. */
const COUNTED = { status: 'active' as const, awaitingPassword: false };

async function loadFacts(
  db: TenantTransaction,
  { from, to, lastFinishedDay, policy }: ReportPeriod,
  departmentId: DepartmentFilter,
  scope: ReportPeople,
): Promise<ReportFacts> {
  const inDepartment = { ...COUNTED, ...scope, ...departmentWhere(departmentId) };
  const range = { gte: asDbDate(from), lte: asDbDate(to) };
  const [people, records, leaves] = await Promise.all([
    db.user.findMany({
      where: inDepartment,
      select: { id: true, departmentId: true, joinedOn: true, createdAt: true },
    }),
    db.attendance.findMany({
      where: { workDate: range, user: inDepartment },
      select: {
        userId: true,
        workDate: true,
        status: true,
        checkInAt: true,
        checkOutAt: true,
        workedOnDayOff: true,
      },
    }),
    loadApprovedLeaves(db, undefined, range.gte, range.lte),
  ]);
  return {
    workingDays: listDatesInRange(from, to).filter(
      (date) => date <= lastFinishedDay && isWorkingDay(date, policy.calendar),
    ),
    people: people.map((person) => ({
      id: person.id,
      departmentId: person.departmentId,
      trackedFrom: trackingStart(person, policy),
    })),
    records: records.map(({ workDate, ...record }) => ({ ...record, date: toIsoDate(workDate) })),
    leaves,
  };
}

async function loadDepartments(db: TenantTransaction) {
  const rows = await db.department.findMany({
    orderBy: { createdAt: 'asc' },
    select: { id: true, nameAr: true, nameEn: true },
  });
  return rows.map(({ id, nameAr, nameEn }) => ({ id, name: { ar: nameAr, en: nameEn } }));
}

/** Null when `departmentId` is not a department of this company; "none" is the people without one. */
export async function loadAttendanceReport(
  db: TenantTransaction,
  period: ReportPeriod,
  departmentId?: DepartmentFilter,
  scope: ReportPeople = {},
): Promise<AttendanceReport | null> {
  const departments = await loadDepartments(db);
  const departmentOf = (id: string | null | undefined) =>
    departments.find((department) => department.id === id) ?? null;
  const withoutDepartment = departmentId === NO_DEPARTMENT;
  const department = withoutDepartment ? null : departmentOf(departmentId);
  if (departmentId && !withoutDepartment && !department) return null;
  const [facts, people] = await Promise.all([
    loadFacts(db, period, departmentId, scope),
    db.user.count({ where: { ...COUNTED, ...scope } }),
  ]);
  const { lateByDepartment, summaryByDepartment, ...figures } = buildAttendanceReport(facts);
  return {
    scope: scope.managerId ? 'team' : 'company',
    people,
    from: period.from,
    to: period.to,
    departments,
    department,
    withoutDepartment,
    ...figures,
    lateByDepartment: [...lateByDepartment]
      .map(([id, count]) => ({ department: departmentOf(id), count }))
      .sort((a, b) => b.count - a.count),
    departmentSummary: [...departments, null].flatMap((department) => {
      const row = summaryByDepartment.get(department?.id ?? null);
      return row ? [{ department, ...row }] : [];
    }),
  };
}
