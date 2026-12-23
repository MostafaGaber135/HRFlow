// Works out the attendance report from plain facts: every finished working day times every person scheduled on it
// is one employee-day, which was attended (on time or late), absent or leave. Pure, so each rule is unit-tested.
import { workedMinutes, type DepartmentReportRow, type IsoDate } from '@hrflow/shared';
import type { DateRange } from '../attendance/approved-leaves.js';
import { isInAnyRange } from '../attendance/day-status.js';
import type { AttendanceStatus } from '../generated/prisma/client.js';

export interface ReportPerson {
  id: string;
  departmentId: string | null;
  /** The first day attendance counts for this person; earlier days are in no figure. */
  trackedFrom: IsoDate;
}

export interface ReportRecord {
  userId: string;
  date: IsoDate;
  status: AttendanceStatus;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  workedOnDayOff: boolean;
}

export interface ReportFacts {
  /** Finished working days, oldest first. */
  workingDays: readonly IsoDate[];
  people: readonly ReportPerson[];
  records: readonly ReportRecord[];
  leaves: ReadonlyMap<string, readonly DateRange[]>;
}

export interface ReportFigures {
  attendanceRate: number | null;
  absenceRate: number | null;
  lateArrivals: number;
  averageDailyHours: number | null;
  /** Check-ins on a weekend or holiday: in no rate, but listed for payroll. */
  daysOffWorked: number;
  trend: { date: IsoDate; rate: number }[];
  /** Keyed by department id; null groups people without a department. */
  lateByDepartment: Map<string | null, number>;
  /** Only departments with people; keyed like lateByDepartment. */
  summaryByDepartment: Map<string | null, DepartmentFigures>;
}

export type DepartmentFigures = Omit<DepartmentReportRow, 'department'>;

const PERCENT = 100;
const ONE_DECIMAL = 10;
const MINUTES_PER_HOUR = 60;

const oneDecimal = (value: number) => Math.round(value * ONE_DECIMAL) / ONE_DECIMAL;
const percent = (part: number, whole: number) => oneDecimal((part / whole) * PERCENT);
const dayKey = (userId: string, date: IsoDate) => `${userId}:${date}`;

function tallyDay(
  date: IsoDate,
  { people, leaves }: ReportFacts,
  statuses: ReadonlyMap<string, AttendanceStatus>,
) {
  const tally = { date, scheduled: 0, attended: 0, absent: 0, leave: 0 };
  for (const person of people) {
    if (date < person.trackedFrom) continue;
    tally.scheduled += 1;
    const status = statuses.get(dayKey(person.id, date));
    if (status === 'present' || status === 'late') tally.attended += 1;
    else if (status === 'leave' || isInAnyRange(date, leaves.get(person.id) ?? []))
      tally.leave += 1;
    else tally.absent += 1;
  }
  return tally;
}

function averageHours(records: readonly ReportRecord[]): number | null {
  const minutes = records.flatMap(({ checkInAt, checkOutAt }) =>
    checkInAt && checkOutAt ? [workedMinutes(checkInAt, checkOutAt, checkOutAt)] : [],
  );
  if (minutes.length === 0) return null;
  const total = minutes.reduce((sum, value) => sum + value, 0);
  return oneDecimal(total / minutes.length / MINUTES_PER_HOUR);
}

function countLate(people: readonly ReportPerson[], records: readonly ReportRecord[]) {
  const departmentOf = new Map(people.map((person) => [person.id, person.departmentId]));
  const counts = new Map<string | null, number>(people.map((person) => [person.departmentId, 0]));
  for (const record of records) {
    const department = departmentOf.get(record.userId);
    if (record.status !== 'late' || department === undefined) continue;
    counts.set(department, (counts.get(department) ?? 0) + 1);
  }
  return counts;
}

type Tally = ReturnType<typeof tallyDay>;

function totalOf(tallies: readonly Tally[]) {
  const sum = (key: 'scheduled' | 'attended' | 'absent' | 'leave') =>
    tallies.reduce((total, tally) => total + tally[key], 0);
  return {
    scheduled: sum('scheduled'),
    attended: sum('attended'),
    absent: sum('absent'),
    leave: sum('leave'),
  };
}

/** The same arithmetic as the whole report, over the people of one department at a time. */
function summarize(
  facts: ReportFacts,
  statuses: ReadonlyMap<string, AttendanceStatus>,
  late: ReadonlyMap<string | null, number>,
): Map<string | null, DepartmentFigures> {
  const summary = new Map<string | null, DepartmentFigures>();
  for (const id of new Set(facts.people.map((person) => person.departmentId))) {
    const people = facts.people.filter((person) => person.departmentId === id);
    const { scheduled, attended, leave } = totalOf(
      facts.workingDays.map((date) => tallyDay(date, { ...facts, people }, statuses)),
    );
    summary.set(id, {
      people: people.length,
      attendanceRate: scheduled ? percent(attended, scheduled) : null,
      lateArrivals: late.get(id) ?? 0,
      leaveDays: leave,
    });
  }
  return summary;
}

export function buildAttendanceReport(facts: ReportFacts): ReportFigures {
  const days = new Set(facts.workingDays);
  const trackedFrom = new Map(facts.people.map((person) => [person.id, person.trackedFrom]));
  const records = facts.records.filter(
    ({ userId, date }) => days.has(date) && date >= (trackedFrom.get(userId) ?? date),
  );
  const statuses = new Map(
    records.map((record) => [dayKey(record.userId, record.date), record.status]),
  );
  const tallies = facts.workingDays.map((date) => tallyDay(date, facts, statuses));
  const { scheduled, attended, absent } = totalOf(tallies);
  const lateByDepartment = countLate(facts.people, records);
  return {
    attendanceRate: scheduled ? percent(attended, scheduled) : null,
    absenceRate: scheduled ? percent(absent, scheduled) : null,
    lateArrivals: [...lateByDepartment.values()].reduce((total, count) => total + count, 0),
    averageDailyHours: averageHours(records),
    daysOffWorked: facts.records.filter((record) => record.workedOnDayOff).length,
    trend: tallies
      .filter((tally) => tally.scheduled > 0)
      .map((tally) => ({ date: tally.date, rate: percent(tally.attended, tally.scheduled) })),
    lateByDepartment,
    summaryByDepartment: summarize(facts, statuses, lateByDepartment),
  };
}
