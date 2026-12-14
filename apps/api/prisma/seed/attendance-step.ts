// Seeds 90 days of attendance per active employee, approved-leave days, and the demo morning (14 Dec 2026).
// Times are Cairo wall-clock values converted to UTC instants, the same way the live check-in will store them.
import {
  DEFAULT_TIME_ZONE,
  DEFAULT_WORK_START,
  GRACE_PERIOD_MINUTES,
  classifyArrival,
  isWorkingDay,
  listDatesInRange,
  zonedTimeToUtc,
  type WorkCalendar,
} from '@hrflow/shared';
import { generateHistory, type GeneratedDay } from './attendance-history.js';
import {
  AHMED_CALENDAR_OVERRIDES,
  ATTENDANCE_HISTORY_DAYS,
  DEMO_TODAY,
  EMPLOYEES,
  LEAVE_REQUESTS,
  type SampleEmployee,
} from './sample-data.js';
import type { Prisma } from '../../src/generated/prisma/client.js';
import { asDate, type IdMap, type Transaction } from './seed-steps.js';

const ARRIVAL_POLICY = { workStart: DEFAULT_WORK_START, gracePeriodMinutes: GRACE_PERIOD_MINUTES };
const MILLISECONDS_PER_DAY = 86_400_000;

type SingleRow = Prisma.AttendanceCreateManyInput;

function shiftDate(isoDate: string, days: number): string {
  return new Date(asDate(isoDate).getTime() + days * MILLISECONDS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

function approvedLeaveDates(employeeKey: string, calendar: WorkCalendar): Set<string> {
  const dates = LEAVE_REQUESTS.filter(
    (request) => request.employeeKey === employeeKey && request.status === 'approved',
  )
    .flatMap((request) => listDatesInRange(request.from, request.to))
    .filter((date) => date <= DEMO_TODAY && isWorkingDay(date, calendar));
  return new Set(dates);
}

function cairo(date: string, time: string | null): Date | null {
  return time ? zonedTimeToUtc(date, time, DEFAULT_TIME_ZONE) : null;
}

function historyRow(base: Pick<SingleRow, 'companyId' | 'userId'>, day: GeneratedDay): SingleRow {
  return {
    ...base,
    workDate: asDate(day.date),
    status: day.status,
    checkInAt: cairo(day.date, day.checkIn),
    checkOutAt: cairo(day.date, day.checkOut),
    minutesLate: day.minutesLate,
  };
}

function todayRow(
  base: Pick<SingleRow, 'companyId' | 'userId'>,
  employee: SampleEmployee,
): SingleRow | null {
  const today = employee.today;
  if (today.status === 'present' || today.status === 'late') {
    const { status, minutesLate } = classifyArrival(today.checkIn, ARRIVAL_POLICY);
    return {
      ...base,
      workDate: asDate(DEMO_TODAY),
      status,
      checkInAt: cairo(DEMO_TODAY, today.checkIn),
      minutesLate,
    };
  }
  return today.status === 'absent'
    ? { ...base, workDate: asDate(DEMO_TODAY), status: 'absent' }
    : null;
}

function rowsForEmployee(
  companyId: string,
  userId: string,
  employee: SampleEmployee,
  calendar: WorkCalendar,
): SingleRow[] {
  const base = { companyId, userId };
  const leaveDates = approvedLeaveDates(employee.key, calendar);
  const history = generateHistory({
    employeeKey: employee.key,
    from: shiftDate(DEMO_TODAY, -ATTENDANCE_HISTORY_DAYS),
    to: shiftDate(DEMO_TODAY, -1),
    calendar,
    policy: ARRIVAL_POLICY,
    leaveDates,
    overrides: employee.key === 'e1' ? AHMED_CALENDAR_OVERRIDES : undefined,
  }).map((day) => historyRow(base, day));
  const leaveRows: SingleRow[] = [...leaveDates].map((date) => ({
    ...base,
    workDate: asDate(date),
    status: 'leave',
  }));
  const today = todayRow(base, employee);
  return [...history, ...leaveRows, ...(today ? [today] : [])];
}

export async function createAttendance(
  tx: Transaction,
  companyId: string,
  userIds: IdMap,
  calendar: WorkCalendar,
): Promise<number> {
  const rows = EMPLOYEES.filter((employee) => employee.active).flatMap((employee) => {
    const userId = userIds.get(employee.key);
    return userId ? rowsForEmployee(companyId, userId, employee, calendar) : [];
  });
  await tx.attendance.createMany({ data: rows });
  return rows.length;
}
