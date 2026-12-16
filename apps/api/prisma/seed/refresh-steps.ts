// Rebuilds the demo employees' attendance, leave requests and related notifications so that they end today. Users,
// company settings, roles and allowances are read, never written; people added by hand are not touched.
import {
  DEFAULT_TIME_ZONE,
  DEFAULT_WORKING_WEEKDAYS,
  clockTimeInTimeZone,
  isoDateInTimeZone,
  yearOf,
  type WorkCalendar,
} from '@hrflow/shared';
import { createAttendance } from './attendance-step.js';
import { createNotifications } from './notification-step.js';
import {
  DEFAULT_USED_LEAVE_DAYS,
  EMAIL_DOMAIN,
  ATTENDANCE_HISTORY_DAYS,
  EMPLOYEES,
  HOLIDAYS,
  LEAVE_REQUESTS,
  NOTIFICATIONS,
  USED_LEAVE_DAYS,
} from './sample-data.js';
import {
  asDate,
  createLeaveRequests,
  type ContentLanguage,
  type IdMap,
  type SaveFile,
  type Transaction,
} from './seed-steps.js';
import { shiftDate, shiftNotifications, shiftRequests, type LocalNow } from './shift-samples.js';

const DAILY_NOTIFICATIONS = ['leave.', 'attendance.'];
const ORIGINAL_CALENDAR: WorkCalendar = {
  workingWeekdays: DEFAULT_WORKING_WEEKDAYS,
  holidays: HOLIDAYS.map((holiday) => holiday.date),
};

export interface DemoCompany {
  companyId: string;
  userIds: IdMap;
}

export interface RefreshOptions {
  now: Date;
  language: ContentLanguage;
  saveFile: SaveFile;
}

export interface RefreshResult {
  attendanceRows: number;
  requests: number;
  /** Files of the requests that were replaced; the caller deletes them once the transaction is saved. */
  replacedFiles: string[];
}

export async function findDemoCompany(tx: Transaction): Promise<DemoCompany | undefined> {
  const users = await tx.user.findMany({
    where: { email: { in: EMPLOYEES.map((person) => `${person.emailLocalPart}@${EMAIL_DOMAIN}`) } },
    select: { id: true, email: true, companyId: true },
  });
  const [first] = users;
  if (!first || users.length < EMPLOYEES.length) return undefined;
  const idByEmail = new Map(users.map((user) => [user.email, user.id]));
  return {
    companyId: first.companyId,
    userIds: new Map(
      EMPLOYEES.map((person) => [
        person.key,
        idByEmail.get(`${person.emailLocalPart}@${EMAIL_DOMAIN}`) ?? '',
      ]),
    ),
  };
}

async function removeDailyData(tx: Transaction, { companyId, userIds }: DemoCompany) {
  const userId = { in: [...userIds.values()] };
  const requests = await tx.leaveRequest.findMany({
    where: { companyId, userId },
    select: { id: true, attachmentStorageKey: true },
  });
  const requestIds = requests.map((request) => request.id);
  await tx.auditLog.deleteMany({
    where: { companyId, entityType: 'LeaveRequest', entityId: { in: requestIds } },
  });
  await tx.notification.deleteMany({
    where: {
      companyId,
      OR: [
        { entityType: 'LeaveRequest', entityId: { in: requestIds } },
        {
          recipientId: userId,
          OR: DAILY_NOTIFICATIONS.map((startsWith) => ({ messageKey: { startsWith } })),
        },
      ],
    },
  });
  await tx.leaveRequest.deleteMany({ where: { id: { in: requestIds } } });
  await tx.attendance.deleteMany({ where: { companyId, userId } });
  return requests.flatMap((request) => request.attachmentStorageKey ?? []);
}

/** Used days of this year as in the design; later years start untouched again (their rows are created on demand). */
async function resetUsedDays(tx: Transaction, demo: DemoCompany, year: number): Promise<void> {
  const { companyId, userIds } = demo;
  const userId = { in: [...userIds.values()] };
  await tx.leaveBalance.deleteMany({ where: { companyId, userId, year: { gt: year } } });
  const types = await tx.leaveType.findMany({
    where: { companyId, yearlyAllowance: { not: null } },
    select: { id: true, key: true, yearlyAllowance: true },
  });
  for (const [employeeKey, id] of userIds)
    for (const type of types) {
      const used: Partial<Record<string, number>> = {
        ...DEFAULT_USED_LEAVE_DAYS,
        ...USED_LEAVE_DAYS[employeeKey],
      };
      const usedDays = used[type.key] ?? 0;
      const key = { userId: id, leaveTypeId: type.id, year };
      await tx.leaveBalance.upsert({
        where: { userId_leaveTypeId_year: key },
        create: { companyId, ...key, usedDays, allowanceDays: type.yearlyAllowance ?? 0 },
        update: { usedDays },
      });
    }
}

/** Attendance reaches back 90 days, so the company must be at least that old or its monthly report is skipped. */
async function ensureOldEnough(tx: Transaction, companyId: string, today: string): Promise<void> {
  const firstDay = shiftDate(today, -ATTENDANCE_HISTORY_DAYS);
  await tx.company.updateMany({
    where: { id: companyId, createdAt: { gt: asDate(firstDay) } },
    data: { createdAt: asDate(`${String(yearOf(firstDay))}-01-01`) },
  });
}

async function currentCalendar(tx: Transaction, companyId: string) {
  const company = await tx.company.findUniqueOrThrow({
    where: { id: companyId },
    include: { holidays: { select: { date: true } } },
  });
  const calendar: WorkCalendar = {
    workingWeekdays: company.workingWeekdays,
    holidays: company.holidays.map(({ date }) => date.toISOString().slice(0, 10)),
  };
  return {
    calendar,
    policy: { workStart: company.workStart, gracePeriodMinutes: company.gracePeriodMinutes },
  };
}

export async function refreshDemo(
  tx: Transaction,
  demo: DemoCompany,
  { now, language, saveFile }: RefreshOptions,
): Promise<RefreshResult> {
  const { companyId, userIds } = demo;
  const date = isoDateInTimeZone(now, DEFAULT_TIME_ZONE);
  const time = clockTimeInTimeZone(now, DEFAULT_TIME_ZONE);
  const localNow: LocalNow = { date, dateTime: `${date} ${time}` };
  const { calendar, policy } = await currentCalendar(tx, companyId);
  await ensureOldEnough(tx, companyId, date);
  const replacedFiles = await removeDailyData(tx, demo);
  const leaveTypes = await tx.leaveType.findMany({ where: { companyId } });
  const requests = shiftRequests(LEAVE_REQUESTS, localNow, {
    original: ORIGINAL_CALENDAR,
    current: calendar,
  });
  await createLeaveRequests(tx, {
    companyId,
    userIds,
    leaveTypeIds: new Map(leaveTypes.map((type) => [type.key, type.id])),
    calendar,
    language,
    requests,
    saveFile,
  });
  await resetUsedDays(tx, demo, yearOf(date));
  const daily = NOTIFICATIONS.filter((entry) =>
    DAILY_NOTIFICATIONS.some((start) => entry.messageKey.startsWith(start)),
  );
  await createNotifications(tx, companyId, userIds, shiftNotifications(daily, localNow));
  const attendanceRows = await createAttendance(tx, companyId, userIds, {
    calendar,
    policy,
    requests,
    today: date,
    /** Only what has happened by now: an arrival at 08:55 is not recorded at 08:30. */
    timeOfDay: time,
  });
  return { attendanceRows, requests: requests.length, replacedFiles };
}
