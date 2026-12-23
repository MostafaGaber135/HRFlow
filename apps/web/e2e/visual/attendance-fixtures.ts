// The design's demo morning (Mon 14 Dec 2026, 08:52:10 Cairo) as the attendance and leave APIs would return
// it: Ahmed's day, his month built with the seed's own history rules, his leave summary, and Sara's team.
import {
  DEFAULT_ROLE_NAMES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_TIME_ZONE,
  DEFAULT_WORK_START,
  GRACE_PERIOD_MINUTES,
  DEFAULT_LEAVE_POLICY,
  HOME_BALANCE_TYPES,
  RECENT_REQUESTS_LIMIT,
  countLeaveDays,
  isWorkingDay,
  listDatesInRange,
  zonedTimeToUtc,
  type AttendanceSummary,
  type DayStatus,
  type LeaveBalanceSummary,
  type LeaveOverview,
  type MonthAttendance,
  type TeamAttendance,
  type TodayAttendance,
} from '@hrflow/shared';
import { generateHistory } from '../../../api/src/demo/data/attendance-history';
import {
  AHMED_CALENDAR_OVERRIDES,
  COMPANY,
  DEMO_TODAY,
  EMPLOYEES,
  HOLIDAYS,
  LEAVE_REQUESTS,
  USED_LEAVE_DAYS,
} from '../../../api/src/demo/data/sample-data';
import { departmentId, sampleEmployeeId } from './employee-fixtures';
import { sampleBalances } from './leave-balance-fixtures';
import { sampleRequestId } from './leave-fixtures';

export const DEMO_NOW = new Date('2026-12-14T06:52:10Z');
const CALENDAR = {
  workingWeekdays: [0, 1, 2, 3, 4],
  holidays: HOLIDAYS.map((holiday) => holiday.date),
};
const AHMED = 'e1';
const MANAGER = 'e2';
const OFFICE_RADIUS_METERS = 150;
/** 0.000378° of latitude north of the office: the prototype's "42 m". */
export const AT_DESK = {
  latitude: COMPANY.officeLatitude + 0.000378,
  longitude: COMPANY.officeLongitude,
};

export function todayAttendance(checkedIn: boolean): TodayAttendance {
  return {
    date: DEMO_TODAY,
    serverTime: DEMO_NOW.toISOString(),
    timeZone: DEFAULT_TIME_ZONE,
    workStart: '09:00',
    workEnd: '17:00',
    dailyTargetMinutes: 480,
    dayOff: null,
    office: {
      latitude: COMPANY.officeLatitude,
      longitude: COMPANY.officeLongitude,
      radiusMeters: OFFICE_RADIUS_METERS,
    },
    record: checkedIn
      ? {
          status: 'present',
          checkInAt: zonedTimeToUtc(DEMO_TODAY, '08:52', DEFAULT_TIME_ZONE).toISOString(),
          checkOutAt: null,
          minutesLate: 0,
          workedOnDayOff: false,
          leftEarly: false,
        }
      : null,
  };
}

function approvedLeaveDates(key: string): Set<string> {
  return new Set(
    LEAVE_REQUESTS.filter(
      (request) => request.employeeKey === key && request.status === 'approved',
    ).flatMap((request) => listDatesInRange(request.from, request.to)),
  );
}

/** Ahmed's month as GET /api/attendance/month resolves it from the seeded rows. */
export function ahmedMonth(month: string, checkedIn: boolean): MonthAttendance {
  const [year = 0, monthNumber = 0] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  const dates = listDatesInRange(`${month}-01`, last);
  const leave = approvedLeaveDates(AHMED);
  const history = new Map(
    generateHistory({
      employeeKey: AHMED,
      from: `${month}-01`,
      to: last < DEMO_TODAY ? last : '2026-12-13',
      calendar: CALENDAR,
      policy: { workStart: DEFAULT_WORK_START, gracePeriodMinutes: GRACE_PERIOD_MINUTES },
      leaveDates: leave,
      overrides: AHMED_CALENDAR_OVERRIDES,
    }).map((day) => [day.date, day.status]),
  );
  const statusOf = (date: string): DayStatus => {
    if (!isWorkingDay(date, CALENDAR))
      return CALENDAR.holidays.includes(date) ? 'holiday' : 'weekend';
    if (leave.has(date)) return 'leave';
    if (date === DEMO_TODAY) return checkedIn ? 'present' : 'none';
    return history.get(date) ?? 'none';
  };
  return {
    month,
    today: DEMO_TODAY,
    days: dates.map((date) => ({ date, status: statusOf(date), workedOnDayOff: false })),
  };
}

export const AHMED_LEAVE: LeaveOverview = {
  year: 2026,
  balances: HOME_BALANCE_TYPES.map(
    (type) =>
      sampleBalances(DEFAULT_LEAVE_POLICY.annual.days, USED_LEAVE_DAYS[AHMED] ?? {}).find(
        (balance) => balance.type === type,
      ) as LeaveBalanceSummary,
  ),
  annualStartsOn: null,
  warnings: [],
  toSettle: 0,
  recent: LEAVE_REQUESTS.filter((request) => request.employeeKey === AHMED)
    .sort((a, b) => (b.audit[0]?.at ?? '').localeCompare(a.audit[0]?.at ?? ''))
    .slice(0, RECENT_REQUESTS_LIMIT)
    .map((request) => ({
      id: sampleRequestId(request.code),
      code: request.code,
      type: request.type,
      from: request.from,
      to: request.to,
      days: countLeaveDays(request.type, request, CALENDAR),
      status: request.status,
    })),
};

const cairo = (time: string) => zonedTimeToUtc(DEMO_TODAY, time, DEFAULT_TIME_ZONE).toISOString();

type SamplePerson = (typeof EMPLOYEES)[number];

function teamRow(person: SamplePerson): TeamAttendance['items'][number] {
  const { today } = person;
  const checkIn = today.status === 'present' || today.status === 'late' ? today.checkIn : null;
  return {
    employee: {
      id: sampleEmployeeId(person.key),
      name: person.name,
      role: { key: person.role, name: DEFAULT_ROLE_NAMES[person.role] },
      department: {
        id: departmentId(person.department),
        name: DEFAULT_DEPARTMENTS[person.department] ?? person.name,
      },
    },
    status: today.status,
    checkInAt: checkIn ? cairo(checkIn) : null,
    checkOutAt: null,
    workedMinutes: null,
    workedOnDayOff: false,
    leftEarly: false,
  };
}

const ACTIVE = EMPLOYEES.filter((person) => person.active);

/** Sara's team this morning as the prototype draws it, herself included; the API lists only her direct reports. */
export const SARA_TEAM: TeamAttendance = {
  date: DEMO_TODAY,
  scope: 'team',
  people: 5,
  department: { id: departmentId('it'), name: DEFAULT_DEPARTMENTS.it ?? { ar: '', en: '' } },
  items: ACTIVE.filter((person) => person.key === MANAGER || person.managerKey === MANAGER).map(
    teamRow,
  ),
};

/** Hoda's view of the same morning: every active employee. */
export const COMPANY_ATTENDANCE: TeamAttendance = {
  date: DEMO_TODAY,
  scope: 'company',
  people: 13,
  department: null,
  items: ACTIVE.map(teamRow),
};

/** The dashboard's head counts for either view. */
export function summaryOf({ date, scope, department, items }: TeamAttendance): AttendanceSummary {
  const count = (status: DayStatus) => items.filter((row) => row.status === status).length;
  return {
    date,
    scope,
    department,
    total: items.length,
    counts: {
      present: count('present'),
      absent: count('absent'),
      late: count('late'),
      leave: count('leave'),
    },
  };
}
