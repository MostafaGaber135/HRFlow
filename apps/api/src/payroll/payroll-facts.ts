// Loads everything one month of pay depends on and works out a payslip per person. The run, its "outdated" check and
// "My month" all start here, so they can never disagree. Read through the tenant client.
import {
  addDays,
  firstDayOf,
  formatEmployeeNumber,
  isoDateInTimeZone,
  lastDayOf,
  leaveTypeKeySchema,
  ledgerCovers,
  listDatesInRange,
  minutesSinceMidnight,
  normalizePayrollSettings,
  usesAnnualBalance,
  type Bilingual,
  type IsoDate,
  type LeaveYearDays,
  type PayrollMonth,
  type PayrollSettings,
  type PayslipSnapshot,
} from '@hrflow/shared';
import { loadAttendancePolicy, type AttendancePolicy } from '../attendance/attendance-policy.js';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';
import { trackingStart } from '../attendance/tracking-start.js';
import type { Prisma } from '../generated/prisma/client.js';
import { loadAnnualAccount, loadLeavePerson, loadLeaveSetup } from '../leave/leave-account.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { calculatePay, salaryOn, type DateSpan, type PayResult } from './payroll-calculation.js';
import {
  findMonthDays,
  type DayDecisions,
  type MonthDays,
  type MonthRecord,
  type MonthRequest,
} from './payroll-days.js';

const PERSON_SELECT = {
  id: true,
  nameAr: true,
  nameEn: true,
  jobTitle: true,
  employeeNumber: true,
  joinedOn: true,
  leftOn: true,
  createdAt: true,
  status: true,
  awaitingPassword: true,
  department: { select: { nameAr: true, nameEn: true } },
  role: { select: { permissions: { select: { permissionKey: true } } } },
} as const satisfies Prisma.UserSelect;
type PersonRow = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;

export const bilingual = (row: { nameAr: string; nameEn: string }): Bilingual => ({
  ar: row.nameAr,
  en: row.nameEn || row.nameAr,
});

export interface MonthSetup {
  month: PayrollMonth;
  span: DateSpan;
  today: IsoDate;
  policy: AttendancePolicy;
  settings: PayrollSettings;
  company: Bilingual;
}

export async function loadMonthSetup(
  db: TenantTransaction,
  month: PayrollMonth,
  now: Date,
): Promise<MonthSetup> {
  const [policy, company] = await Promise.all([
    loadAttendancePolicy(db),
    db.company.findFirstOrThrow({ select: { nameAr: true, nameEn: true, payrollSettings: true } }),
  ]);
  return {
    month,
    span: { from: firstDayOf(month), to: lastDayOf(month) },
    today: isoDateInTimeZone(now, policy.timeZone),
    policy,
    settings: normalizePayrollSettings(company.payrollSettings),
    company: bilingual(company),
  };
}

/** The part of the month a person works here, or null. An inactive person without a leaving date has none. */
function employedSpan(person: PersonRow, { span }: MonthSetup): DateSpan | null {
  if (person.status === 'inactive' && !person.leftOn) return null;
  const joined = toIsoDate(person.joinedOn);
  const left = person.leftOn ? toIsoDate(person.leftOn) : span.to;
  const employed = {
    from: joined > span.from ? joined : span.from,
    to: left < span.to ? left : span.to,
  };
  return employed.from <= employed.to ? employed : null;
}

/** Null for people who do not check in: still invited, or without the permission to. */
function trackedFrom(person: PersonRow, policy: AttendancePolicy): IsoDate | null {
  const checksIn = person.role.permissions.some((grant) => grant.permissionKey === 'att.self');
  return checksIn && !person.awaitingPassword ? trackingStart(person, policy) : null;
}

const REQUEST_SELECT = {
  id: true,
  code: true,
  userId: true,
  status: true,
  startDate: true,
  endDate: true,
  lateNotice: true,
  leaveType: { select: { key: true } },
  years: { select: { year: true, days: true } },
} as const satisfies Prisma.LeaveRequestSelect;
type RequestRow = Prisma.LeaveRequestGetPayload<{ select: typeof REQUEST_SELECT }>;

const typeOf = (row: RequestRow) => leaveTypeKeySchema.parse(row.leaveType.key);

function addParts(sum: readonly LeaveYearDays[], more: readonly LeaveYearDays[]): LeaveYearDays[] {
  const days = new Map(sum.map((part) => [part.year, part.days]));
  for (const part of more) days.set(part.year, (days.get(part.year) ?? 0) + part.days);
  return [...days].map(([year, count]) => ({ year, days: count }));
}

/** The person's pending annual and casual requests the balance covers, the first ones sent first. */
async function coveredRequests(db: TenantTransaction, userId: string): Promise<Set<string>> {
  const pending = await db.leaveRequest.findMany({
    where: { userId, status: 'pending', leaveType: { key: { in: ['annual', 'casual'] } } },
    select: REQUEST_SELECT,
    orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
  });
  const covered = new Set<string>();
  const years = pending.flatMap((row) => row.years.map(({ year }) => year));
  if (years.length === 0) return covered;
  const [setup, person] = await Promise.all([loadLeaveSetup(db), loadLeavePerson(db, userId)]);
  const [first, last] = [Math.min(...years), Math.max(...years)];
  const { ledger } = await loadAnnualAccount(db, userId, setup, person, last, first);
  let held: LeaveYearDays[] = [];
  for (const row of pending) {
    const next = addParts(held, row.years);
    if (!ledgerCovers(ledger, next)) continue;
    held = next;
    covered.add(row.id);
  }
  return covered;
}

async function loadRequests(
  db: TenantTransaction,
  { span }: MonthSetup,
  userIds: readonly string[],
): Promise<Map<string, MonthRequest[]>> {
  const rows = await db.leaveRequest.findMany({
    where: {
      userId: { in: [...userIds] },
      status: { in: ['pending', 'approved', 'rejected'] },
      startDate: { lte: asDbDate(span.to) },
      endDate: { gte: asDbDate(span.from) },
    },
    select: REQUEST_SELECT,
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });
  const awaiting = rows.filter((row) => row.status === 'pending' && usesAnnualBalance(typeOf(row)));
  const covered = new Set<string>();
  for (const userId of new Set(awaiting.map((row) => row.userId)))
    for (const id of await coveredRequests(db, userId)) covered.add(id);
  const byUser = new Map<string, MonthRequest[]>();
  for (const row of rows) {
    const type = typeOf(row);
    const request: MonthRequest = {
      id: row.id,
      code: row.code,
      type,
      status: row.status,
      from: toIsoDate(row.startDate),
      to: toIsoDate(row.endDate),
      lateNotice: row.lateNotice,
      covered: !usesAnnualBalance(type) || covered.has(row.id),
    };
    byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), request]);
  }
  return byUser;
}

async function loadRecords(
  db: TenantTransaction,
  { span }: MonthSetup,
  userIds: readonly string[],
): Promise<Map<string, MonthRecord[]>> {
  const rows = await db.attendance.findMany({
    where: {
      userId: { in: [...userIds] },
      workDate: { gte: asDbDate(span.from), lte: asDbDate(span.to) },
    },
    select: {
      userId: true,
      workDate: true,
      status: true,
      minutesLate: true,
      workedOnDayOff: true,
    },
  });
  const byUser = new Map<string, MonthRecord[]>();
  for (const { userId, workDate, ...record } of rows)
    byUser.set(userId, [...(byUser.get(userId) ?? []), { ...record, date: toIsoDate(workDate) }]);
  return byUser;
}

export interface PersonMonth {
  person: PersonRow;
  employed: DateSpan;
  tracked: boolean;
  month: MonthDays;
}

/** Everybody employed in the month (or only `userIds`), with their days. */
export async function loadPeopleMonth(
  db: TenantTransaction,
  setup: MonthSetup,
  options: { userIds?: readonly string[]; decisions?: ReadonlyMap<string, DayDecisions> } = {},
): Promise<PersonMonth[]> {
  const people = await db.user.findMany({
    where: {
      ...(options.userIds ? { id: { in: [...options.userIds] } } : {}),
      joinedOn: { lte: asDbDate(setup.span.to) },
      OR: [{ leftOn: null }, { leftOn: { gte: asDbDate(setup.span.from) } }],
    },
    select: PERSON_SELECT,
    orderBy: [{ employeeNumber: 'asc' }, { id: 'asc' }],
  });
  const ids = people.map(({ id }) => id);
  const [requests, records] = await Promise.all([
    loadRequests(db, setup, ids),
    loadRecords(db, setup, ids),
  ]);
  return people.flatMap((person) => {
    const employed = employedSpan(person, setup);
    if (!employed) return [];
    const start = trackedFrom(person, setup.policy);
    const month = findMonthDays({
      dates: listDatesInRange(employed.from, employed.to),
      today: setup.today,
      trackedFrom: start,
      calendar: setup.policy.calendar,
      records: records.get(person.id) ?? [],
      requests: requests.get(person.id) ?? [],
      settings: setup.settings,
      decisions: options.decisions?.get(person.id),
    });
    return [{ person, employed, tracked: start !== null, month }];
  });
}

export interface PayslipDraft {
  userId: string;
  snapshot: PayslipSnapshot;
  pay: Omit<PayResult, 'warnings' | 'salaryPiasters'>;
}

export interface MonthDraft {
  setup: MonthSetup;
  payslips: PayslipDraft[];
  withoutSalary: PersonRow[];
}

/** What the owner chose for single days of a run, by person. */
export async function loadDecisions(
  db: TenantTransaction,
  where: Prisma.PayrollDayDecisionWhereInput,
): Promise<Map<string, DayDecisions>> {
  const rows = await db.payrollDayDecision.findMany({
    where,
    select: { userId: true, date: true, choice: true },
  });
  const byUser = new Map<string, Map<IsoDate, 'deduct' | 'waive'>>();
  for (const { userId, date, choice } of rows) {
    const own = byUser.get(userId) ?? new Map<IsoDate, 'deduct' | 'waive'>();
    byUser.set(userId, own.set(toIsoDate(date), choice));
  }
  return byUser;
}

async function loadRunInputs(db: TenantTransaction, runId: string) {
  const [decisions, manual, adjustments] = await Promise.all([
    loadDecisions(db, { runId }),
    db.payrollManualFields.findMany({ where: { runId } }),
    db.payrollAdjustment.findMany({
      where: { runId, ignored: false },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
  ]);
  return { decisions, manual, adjustments };
}

export async function loadSalaries(db: TenantTransaction, userIds: readonly string[]) {
  const rows = await db.employeeSalary.findMany({
    where: { userId: { in: [...userIds] } },
    orderBy: { startsOn: 'asc' },
  });
  const byUser = new Map<string, { startsOn: IsoDate; amountPiasters: number }[]>();
  for (const { userId, startsOn, amountPiasters } of rows)
    byUser.set(userId, [
      ...(byUser.get(userId) ?? []),
      { startsOn: toIsoDate(startsOn), amountPiasters },
    ]);
  return byUser;
}

/** The payslips a run would have if it were calculated now. */
export async function draftMonth(
  db: TenantTransaction,
  month: PayrollMonth,
  now: Date,
  runId: string,
): Promise<MonthDraft> {
  const setup = await loadMonthSetup(db, month, now);
  const { decisions, manual, adjustments } = await loadRunInputs(db, runId);
  const people = await loadPeopleMonth(db, setup, { decisions });
  const ids = people.map(({ person }) => person.id);
  const [salaries, items] = await Promise.all([
    loadSalaries(db, ids),
    db.payItem.findMany({
      where: { userId: { in: ids } },
      orderBy: [{ startsOn: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const { workStart, workEnd, calendar } = setup.policy;
  const draft: MonthDraft = { setup, payslips: [], withoutSalary: [] };
  for (const { person, employed, tracked, month: found } of people) {
    const own = salaries.get(person.id) ?? [];
    if (salaryOn(own, employed.to) === null) {
      draft.withoutSalary.push(person);
      continue;
    }
    const fields = manual.find((row) => row.userId === person.id);
    const { warnings, salaryPiasters, ...pay } = calculatePay({
      month: setup.span,
      employed,
      salaries: own,
      items: items
        .filter((item) => item.userId === person.id)
        .map(({ kind, name, amountPiasters, startsOn, endsOn }) => ({
          ...{ kind, name, amountPiasters },
          startsOn: toIsoDate(startsOn),
          endsOn: endsOn ? toIsoDate(endsOn) : null,
        })),
      settings: setup.settings,
      calendar,
      workMinutes: minutesSinceMidnight(workEnd) - minutesSinceMidnight(workStart),
      days: found.days,
      taxPiasters: fields?.taxPiasters ?? null,
      insurancePiasters: fields?.insurancePiasters ?? null,
      adjustments: adjustments.filter((row) => row.userId === person.id),
    });
    draft.payslips.push({
      userId: person.id,
      pay,
      snapshot: {
        name: bilingual(person),
        employeeNumber: formatEmployeeNumber(person.employeeNumber),
        jobTitle: person.jobTitle,
        department: person.department ? bilingual(person.department) : null,
        company: setup.company,
        salaryPiasters,
        from: employed.from,
        to: employed.to,
        settings: setup.settings,
        attendance: found.summary,
        days: found.days,
        deductedHundredths: found.deductedHundredths,
        warnings: [...warnings, ...(tracked ? [] : ['notTracked' as const])],
      },
    });
  }
  return draft;
}

/** The day after the last approved month: nothing before it may change any more. Null before the first approval. */
export async function openFrom(db: TenantTransaction): Promise<IsoDate | null> {
  const last = await db.payrollRun.findFirst({
    where: { status: 'approved' },
    orderBy: { month: 'desc' },
    select: { month: true },
  });
  return last ? addDays(lastDayOf(last.month), 1) : null;
}
