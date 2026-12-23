// Reading attendance over time: your own month for the calendar, and one day for the people who report to you (or,
// with att.edit, the whole company). Missing days are worked out by resolveDayStatus, not stored.
import { Injectable } from '@nestjs/common';
import {
  TEAM_ATTENDANCE_PAGE_SIZE,
  isoDateInTimeZone,
  listDatesInRange,
  workedMinutes,
  type AttendanceSummary,
  type DepartmentFilter,
  type TeamStatusFilter,
  type IsoDate,
  type MonthAttendance,
  type TeamAttendance,
  type TeamAttendanceRow,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { peopleWhere, scopeOf } from '../authorization/people-scope.js';
import { Clock } from '../common/clock.js';
import { departmentWhere } from '../common/department-filter.js';
import type { AttendanceStatus, Prisma } from '../generated/prisma/client.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { loadApprovedLeaves } from './approved-leaves.js';
import { loadAttendancePolicy, type AttendancePolicy } from './attendance-policy.js';
import { asDbDate, isInAnyRange, resolveDayStatus, toIsoDate } from './day-status.js';
import { trackingStart } from './tracking-start.js';

export interface TeamFilters {
  date?: IsoDate | undefined;
  q?: string | undefined;
  departmentId?: DepartmentFilter;
  status?: TeamStatusFilter | undefined;
}

const matches = (row: TeamAttendanceRow, status: TeamStatusFilter) =>
  status === 'workedOnDayOff' ? row.workedOnDayOff : row.status === status;

const PERSON_SELECT = {
  id: true,
  nameAr: true,
  nameEn: true,
  joinedOn: true,
  createdAt: true,
  role: { select: { key: true, nameAr: true, nameEn: true } },
  department: { select: { id: true, nameAr: true, nameEn: true } },
} as const;

type Person = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;
interface StoredDay {
  userId: string;
  status: AttendanceStatus;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  workedOnDayOff: boolean;
  leftEarly: boolean;
}

function lastDayOfMonth(month: string): IsoDate {
  const [year = 0, monthNumber = 0] = month.split('-').map(Number);
  return toIsoDate(new Date(Date.UTC(year, monthNumber, 0)));
}

function searchFilter(q: string | undefined): Prisma.UserWhereInput {
  if (!q) return {};
  return { OR: [{ nameAr: { contains: q } }, { nameEn: { contains: q, mode: 'insensitive' } }] };
}

function toRow(person: Person, record: StoredDay | undefined, status: TeamAttendanceRow['status']) {
  const checkInAt = record?.checkInAt ?? null;
  const checkOutAt = record?.checkOutAt ?? null;
  return {
    employee: {
      id: person.id,
      name: { ar: person.nameAr, en: person.nameEn || person.nameAr },
      role: { key: person.role.key, name: { ar: person.role.nameAr, en: person.role.nameEn } },
      department: person.department
        ? {
            id: person.department.id,
            name: { ar: person.department.nameAr, en: person.department.nameEn },
          }
        : null,
    },
    status,
    checkInAt: checkInAt?.toISOString() ?? null,
    checkOutAt: checkOutAt?.toISOString() ?? null,
    workedMinutes:
      checkInAt && checkOutAt ? workedMinutes(checkInAt, checkOutAt, checkOutAt) : null,
    workedOnDayOff: record?.workedOnDayOff ?? false,
    leftEarly: record?.leftEarly ?? false,
  };
}

@Injectable()
export class AttendanceHistoryService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async month(actor: AuthenticatedUser, month: string): Promise<MonthAttendance> {
    const policy = await loadAttendancePolicy(this.tenant.db);
    const today = isoDateInTimeZone(this.clock.now(), policy.timeZone);
    const dates = listDatesInRange(`${month}-01`, lastDayOfMonth(month));
    const range = { gte: asDbDate(dates[0] ?? today), lte: asDbDate(dates.at(-1) ?? today) };
    const [person, records, leaves] = await Promise.all([
      this.tenant.db.user.findFirstOrThrow({
        where: { id: actor.id },
        select: { joinedOn: true, createdAt: true },
      }),
      this.tenant.db.attendance.findMany({
        where: { userId: actor.id, workDate: range },
        select: { workDate: true, status: true, workedOnDayOff: true },
      }),
      loadApprovedLeaves(this.tenant.db, [actor.id], range.gte, range.lte),
    ]);
    const byDate = new Map(records.map((record) => [toIsoDate(record.workDate), record]));
    const trackedFrom = trackingStart(person, policy);
    const days = dates.map((date) => ({
      date,
      status: resolveDayStatus({
        date,
        today,
        trackedFrom,
        recordStatus: byDate.get(date)?.status ?? null,
        onApprovedLeave: isInAnyRange(date, leaves.get(actor.id) ?? []),
        calendar: policy.calendar,
      }),
      workedOnDayOff: byDate.get(date)?.workedOnDayOff ?? false,
    }));
    return { month, today, days };
  }

  async team(actor: AuthenticatedUser, filters: TeamFilters): Promise<TeamAttendance> {
    const policy = await loadAttendancePolicy(this.tenant.db);
    const today = isoDateInTimeZone(this.clock.now(), policy.timeZone);
    const date = filters.date ?? today;
    const scope = scopeOf(actor, 'attendance');
    // Invited people cannot check in yet, so they are not counted.
    const everyone = {
      ...{ status: 'active' as const, awaitingPassword: false },
      ...peopleWhere(actor, 'attendance'),
    };
    const [people, total] = await Promise.all([
      this.tenant.db.user.findMany({
        where: {
          ...everyone,
          ...departmentWhere(filters.departmentId),
          AND: [searchFilter(filters.q)],
        },
        select: PERSON_SELECT,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: TEAM_ATTENDANCE_PAGE_SIZE,
      }),
      this.tenant.db.user.count({ where: everyone }),
    ]);
    const rows = await this.rowsFor(people, date, today, policy);
    const { status } = filters;
    return {
      date,
      scope,
      department: scope === 'team' ? await this.departmentOf(actor) : null,
      people: total,
      items: status ? rows.filter((row) => matches(row, status)) : rows,
    };
  }

  /** Today's head counts for the dashboard, over the same people as the unfiltered team table. */
  async summary(actor: AuthenticatedUser): Promise<AttendanceSummary> {
    const { items: rows, date, scope, department } = await this.team(actor, {});
    // Somebody hired for a later date is in the table with a dash, but not among today's people.
    const items = rows.filter((row) => row.status !== 'untracked');
    const countOf = (status: TeamAttendanceRow['status']) =>
      items.filter((row) => row.status === status).length;
    return {
      date,
      scope,
      department,
      total: items.length,
      counts: {
        present: countOf('present'),
        absent: countOf('absent'),
        late: countOf('late'),
        leave: countOf('leave'),
      },
    };
  }

  private async rowsFor(
    people: Person[],
    date: IsoDate,
    today: IsoDate,
    policy: AttendancePolicy,
  ): Promise<TeamAttendanceRow[]> {
    const ids = people.map((person) => person.id);
    const day = asDbDate(date);
    const [records, leaves] = await Promise.all([
      this.tenant.db.attendance.findMany({
        where: { userId: { in: ids }, workDate: day },
        select: {
          userId: true,
          status: true,
          checkInAt: true,
          checkOutAt: true,
          workedOnDayOff: true,
          leftEarly: true,
        },
      }),
      loadApprovedLeaves(this.tenant.db, ids, day, day),
    ]);
    const byUser = new Map<string, StoredDay>(records.map((record) => [record.userId, record]));
    return people.map((person) => {
      const record = byUser.get(person.id);
      const status = resolveDayStatus({
        date,
        today,
        trackedFrom: trackingStart(person, policy),
        recordStatus: record?.status ?? null,
        onApprovedLeave: isInAnyRange(date, leaves.get(person.id) ?? []),
        calendar: policy.calendar,
      });
      return toRow(person, record, status);
    });
  }

  private async departmentOf(actor: AuthenticatedUser): Promise<TeamAttendance['department']> {
    const person = await this.tenant.db.user.findFirst({
      where: { id: actor.id },
      select: { department: { select: { id: true, nameAr: true, nameEn: true } } },
    });
    const department = person?.department;
    return department
      ? { id: department.id, name: { ar: department.nameAr, en: department.nameEn } }
      : null;
  }
}
