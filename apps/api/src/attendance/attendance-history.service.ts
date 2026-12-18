// Reading attendance over time: your own month for the calendar, and one day for your team (or, with
// att.edit, the whole company). Missing days are worked out by resolveDayStatus, not stored.
import { Injectable } from '@nestjs/common';
import {
  TEAM_ATTENDANCE_PAGE_SIZE,
  isoDateInTimeZone,
  listDatesInRange,
  workedMinutes,
  type AttendanceSummary,
  type DepartmentFilter,
  type IsoDate,
  type MonthAttendance,
  type TeamAttendance,
  type TeamAttendanceRow,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { Clock } from '../common/clock.js';
import { departmentWhere } from '../common/department-filter.js';
import type { AttendanceStatus, Prisma } from '../generated/prisma/client.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { loadApprovedLeaves } from './approved-leaves.js';
import { loadAttendancePolicy, type AttendancePolicy } from './attendance-policy.js';
import { asDbDate, isInAnyRange, resolveDayStatus, toIsoDate } from './day-status.js';

export interface TeamFilters {
  date?: IsoDate | undefined;
  q?: string | undefined;
  departmentId?: DepartmentFilter;
  status?: string | undefined;
}

const PERSON_SELECT = {
  id: true,
  nameAr: true,
  nameEn: true,
  joinedOn: true,
  role: { select: { key: true, nameAr: true, nameEn: true } },
  department: { select: { id: true, nameAr: true, nameEn: true } },
} as const;

type Person = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;
interface StoredDay {
  userId: string;
  status: AttendanceStatus;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  workedOnHoliday: boolean;
}

function lastDayOfMonth(month: string): IsoDate {
  const [year = 0, monthNumber = 0] = month.split('-').map(Number);
  return toIsoDate(new Date(Date.UTC(year, monthNumber, 0)));
}

function searchFilter(q: string | undefined): Prisma.UserWhereInput {
  if (!q) return {};
  return { OR: [{ nameAr: { contains: q } }, { nameEn: { contains: q, mode: 'insensitive' } }] };
}

/** att.edit sees everyone; otherwise you and the people who report to you. */
function scopeOf(actor: AuthenticatedUser): TeamAttendance['scope'] {
  return actor.permissions.has('att.edit') ? 'company' : 'team';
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
    workedOnHoliday: record?.workedOnHoliday ?? false,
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
      this.tenant.db.user.findFirstOrThrow({ where: { id: actor.id }, select: { joinedOn: true } }),
      this.tenant.db.attendance.findMany({
        where: { userId: actor.id, workDate: range },
        select: { workDate: true, status: true },
      }),
      loadApprovedLeaves(this.tenant.db, [actor.id], range.gte, range.lte),
    ]);
    const byDate = new Map(records.map((record) => [toIsoDate(record.workDate), record.status]));
    const days = dates.map((date) => ({
      date,
      status: resolveDayStatus({
        date,
        today,
        joinedOn: toIsoDate(person.joinedOn),
        recordStatus: byDate.get(date) ?? null,
        onApprovedLeave: isInAnyRange(date, leaves.get(actor.id) ?? []),
        calendar: policy.calendar,
      }),
    }));
    return { month, today, days };
  }

  async team(actor: AuthenticatedUser, filters: TeamFilters): Promise<TeamAttendance> {
    const policy = await loadAttendancePolicy(this.tenant.db);
    const today = isoDateInTimeZone(this.clock.now(), policy.timeZone);
    const date = filters.date ?? today;
    const scope = scopeOf(actor);
    const people = await this.tenant.db.user.findMany({
      where: this.teamWhere(actor, scope, filters),
      select: PERSON_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: TEAM_ATTENDANCE_PAGE_SIZE,
    });
    const rows = await this.rowsFor(people, date, today, policy);
    return {
      date,
      scope,
      department: scope === 'team' ? await this.departmentOf(actor) : null,
      items: filters.status ? rows.filter((row) => row.status === filters.status) : rows,
    };
  }

  /** Today's head counts for the dashboard, over the same people as the unfiltered team table. */
  async summary(actor: AuthenticatedUser): Promise<AttendanceSummary> {
    const { items, date, scope, department } = await this.team(actor, {});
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

  private teamWhere(
    actor: AuthenticatedUser,
    scope: TeamAttendance['scope'],
    filters: TeamFilters,
  ): Prisma.UserWhereInput {
    // Invited people cannot check in yet, so they are not counted.
    return {
      status: 'active',
      awaitingPassword: false,
      ...(scope === 'team' ? { OR: [{ id: actor.id }, { managerId: actor.id }] } : {}),
      ...departmentWhere(filters.departmentId),
      AND: [searchFilter(filters.q)],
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
          workedOnHoliday: true,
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
        joinedOn: toIsoDate(person.joinedOn),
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
