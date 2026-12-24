// Seeds 95 days (two whole months and the current one) of attendance per active employee, approved-leave days, and the last day as the demo morning.
// Times are Cairo wall-clock values converted to UTC instants, the same way the live check-in will store them.
import {
  DEFAULT_TIME_ZONE,
  DEFAULT_WORK_START,
  GRACE_PERIOD_MINUTES,
  classifyArrival,
  isWorkingDay,
  listDatesInRange,
  zonedTimeToUtc,
  type ArrivalPolicy,
  type IsoDate,
  type WorkCalendar,
} from '@hrflow/shared';
import { buildDay, generateHistory, startShift, type GeneratedDay } from './attendance-history.js';
import {
  AHMED_CALENDAR_OVERRIDES,
  ATTENDANCE_HISTORY_DAYS,
  DEMO_TODAY,
  EMPLOYEES,
  type SampleEmployee,
  type SampleRequest,
} from './sample-data.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { asDate, type IdMap, type Transaction } from './seed-steps.js';
import { shiftDate } from './shift-samples.js';

const DEPARTED_AFTER = '17:30';
const ARRIVAL_POLICY: ArrivalPolicy = {
  workStart: DEFAULT_WORK_START,
  gracePeriodMinutes: GRACE_PERIOD_MINUTES,
};

type SingleRow = Prisma.AttendanceCreateManyInput;

export interface AttendancePlan {
  calendar: WorkCalendar;
  policy: ArrivalPolicy;
  requests: readonly SampleRequest[];
  /** The last day; it is recorded only up to `timeOfDay`. */
  today: IsoDate;
  timeOfDay: string;
}

/** The design shows Mahmoud arriving at 09:34 while its clock says 08:52, so the seed keeps the whole morning. */
export const DEMO_MORNING = {
  policy: ARRIVAL_POLICY,
  today: DEMO_TODAY,
  timeOfDay: '10:00',
} as const;

function approvedLeaveDates(employeeKey: string, plan: AttendancePlan): Set<string> {
  const dates = plan.requests
    .filter((request) => request.employeeKey === employeeKey && request.status === 'approved')
    .flatMap((request) => listDatesInRange(request.from, request.to))
    .filter((date) => date <= plan.today && isWorkingDay(date, plan.calendar));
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

/** Today as the design shows it, at the company's own start time and only as far as the day has got. */
function todayRow(
  base: Pick<SingleRow, 'companyId' | 'userId'>,
  employee: SampleEmployee,
  plan: AttendancePlan,
): SingleRow | null {
  const { policy, today: date, timeOfDay, calendar } = plan;
  if (!isWorkingDay(date, calendar)) return null;
  const { today } = employee;
  if (today.status === 'present' || today.status === 'late') {
    const checkIn = startShift(today.checkIn, policy);
    if (checkIn > timeOfDay) return null;
    const { checkOut } = buildDay(employee.key, date, today.status, policy);
    const { status, minutesLate } = classifyArrival(checkIn, policy);
    const departed = timeOfDay > startShift(DEPARTED_AFTER, policy);
    return {
      ...base,
      workDate: asDate(date),
      status,
      checkInAt: cairo(date, checkIn),
      checkOutAt: departed ? cairo(date, checkOut) : null,
      minutesLate,
    };
  }
  return today.status === 'absent' && timeOfDay > policy.workStart
    ? { ...base, workDate: asDate(date), status: 'absent' }
    : null;
}

function rowsForEmployee(
  base: Pick<SingleRow, 'companyId' | 'userId'>,
  employee: SampleEmployee,
  plan: AttendancePlan,
): SingleRow[] {
  const leaveDates = approvedLeaveDates(employee.key, plan);
  const history = generateHistory({
    employeeKey: employee.key,
    from: shiftDate(plan.today, -ATTENDANCE_HISTORY_DAYS),
    to: shiftDate(plan.today, -1),
    calendar: plan.calendar,
    policy: plan.policy,
    leaveDates,
    overrides: employee.key === 'e1' ? AHMED_CALENDAR_OVERRIDES : undefined,
  }).map((day) => historyRow(base, day));
  const leaveRows: SingleRow[] = [...leaveDates].map((date) => ({
    ...base,
    workDate: asDate(date),
    status: 'leave',
  }));
  const today = leaveDates.has(plan.today) ? null : todayRow(base, employee, plan);
  return [...history, ...leaveRows, ...(today ? [today] : [])];
}

export async function createAttendance(
  tx: Transaction,
  companyId: string,
  userIds: IdMap,
  plan: AttendancePlan,
): Promise<number> {
  const rows = EMPLOYEES.filter((employee) => employee.active).flatMap((employee) => {
    const userId = userIds.get(employee.key);
    return userId ? rowsForEmployee({ companyId, userId }, employee, plan) : [];
  });
  await tx.attendance.createMany({ data: rows });
  return rows.length;
}
