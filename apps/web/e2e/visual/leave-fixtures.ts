// The sample company's leave requests as the leave API would return them on the demo morning: Ahmed's own list
// and form options, Sara's queue, and any request in full. Reasons are free text, so they follow the locale.
import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LEAVE_POLICY,
  DEFAULT_TIME_ZONE,
  countLeaveDays,
  zonedTimeToUtc,
  type BalanceImpact,
  type LeaveFormOptions,
  type LeaveRequestDetail,
  type LeaveRequestList,
  type PendingApprovals,
  type RoleKey,
} from '@hrflow/shared';
import {
  DEMO_TODAY,
  EMPLOYEES,
  HOLIDAYS,
  LEAVE_REQUESTS,
  USED_LEAVE_DAYS,
} from '../../../api/src/demo/data/sample-data';
import { sampleEmployeeId } from './employee-fixtures';
import { sampleBalances } from './leave-balance-fixtures';

type Sample = (typeof LEAVE_REQUESTS)[number];
export type SampleLocale = 'ar' | 'en';

export const LEAVE_CALENDAR = {
  workingWeekdays: [0, 1, 2, 3, 4],
  holidays: HOLIDAYS.map((holiday) => holiday.date),
};
const AHMED = 'e1';
const MANAGER = 'e2';
const YEARS = [2026, 2027] as const;

function personOf(key: string) {
  const person = EMPLOYEES.find((candidate) => candidate.key === key);
  if (!person) throw new Error(`No sample person ${key}`);
  return {
    id: sampleEmployeeId(key),
    name: person.name,
    department: DEFAULT_DEPARTMENTS[person.department] ?? null,
  };
}

const actorOf = (key: string) => {
  const { id, name } = personOf(key);
  return { id, name };
};

const MANAGER_APPROVES = { kind: 'manager' as const, person: actorOf(MANAGER) };

/** A stable uuid for a request code: 'R-1052' ends in …1052. */
export function sampleRequestId(code: string): string {
  return `00000000-0000-4000-b000-${code.slice(2).padStart(12, '0')}`;
}

function instantOf(at: string): string {
  return zonedTimeToUtc(at.slice(0, 10), at.slice(11), DEFAULT_TIME_ZONE).toISOString();
}

function eventAt(request: Sample, ...events: string[]): string | undefined {
  const entry = request.audit.find((candidate) => events.includes(candidate.event));
  return entry && instantOf(entry.at);
}

function summaryOf(request: Sample) {
  const { code, type, from, to, status } = request;
  return {
    id: sampleRequestId(code),
    code,
    type,
    from,
    to,
    status,
    days: countLeaveDays(type, { from, to }, LEAVE_CALENDAR),
    lateNotice: false,
    createdAt: eventAt(request, 'created') ?? '',
    submittedAt: eventAt(request, 'submitted') ?? null,
    attachment: request.attachmentName
      ? { name: request.attachmentName, downloadable: true }
      : null,
  };
}

export function ahmedRequests(status: string | null): LeaveRequestList {
  const items = LEAVE_REQUESTS.filter(
    (request) => request.employeeKey === AHMED && (!status || request.status === status),
  )
    .map(summaryOf)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { items, total: items.length };
}

/** Annual leave taken from the person's 21 days, as the approver sees it before deciding. */
function impactOf(request: Sample): BalanceImpact[] {
  if (request.type !== 'annual' && request.type !== 'casual') return [];
  const used = USED_LEAVE_DAYS[request.employeeKey] ?? {};
  const before = DEFAULT_LEAVE_POLICY.annual.days - (used.annual ?? 0) - (used.casual ?? 0);
  const { days } = summaryOf(request);
  const casual =
    request.type === 'casual'
      ? {
          usedBefore: used.casual ?? 0,
          usedAfter: (used.casual ?? 0) + days,
          maxDaysPerYear: DEFAULT_LEAVE_POLICY.casual.maxDaysPerYear,
        }
      : null;
  return [{ year: YEARS[0], before, after: before - days, casual }];
}

export function saraApprovals(locale: SampleLocale): PendingApprovals {
  const items = LEAVE_REQUESTS.filter((request) => request.status === 'pending')
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((request) => ({
      ...summaryOf(request),
      employee: personOf(request.employeeKey),
      reason: request.reason[locale],
      approver: MANAGER_APPROVES,
      awaitsYou: true,
      balanceImpact: impactOf(request),
    }));
  return { items, total: items.length };
}

export function requestDetail(
  id: string,
  role: RoleKey,
  locale: SampleLocale,
): LeaveRequestDetail | undefined {
  const request = LEAVE_REQUESTS.find((candidate) => sampleRequestId(candidate.code) === id);
  if (!request) return undefined;
  const decidedAt = eventAt(request, 'approved', 'rejected');
  const summary = summaryOf(request);
  return {
    ...summary,
    employee: personOf(request.employeeKey),
    lineManager: actorOf(MANAGER),
    reason: request.reason[locale],
    decision: decidedAt ? { by: actorOf(MANAGER), at: decidedAt, automatic: false } : null,
    approver: decidedAt ? null : MANAGER_APPROVES,
    comments: request.comments.map((comment, index) => ({
      id: `00000000-0000-4001-b000-${String(index).padStart(12, '0')}`,
      author: actorOf(comment.byKey),
      body: comment.text[locale],
      at: instantOf(comment.at),
      canDelete: false,
    })),
    history: request.audit
      .map((entry, index) => ({
        id: `00000000-0000-4002-b000-${String(index).padStart(12, '0')}`,
        event: entry.event,
        actor: actorOf(entry.byKey),
        at: instantOf(entry.at),
      }))
      .reverse(),
    viewer: {
      canDecide: role !== 'employee' && request.status === 'pending',
      canSubmit: role === 'employee' && request.status === 'draft',
      canWithdraw: role === 'employee' && request.status === 'pending',
    },
    years: [{ year: YEARS[0], days: summary.days }],
    balanceImpact: [],
  };
}

const AHMED_USED = USED_LEAVE_DAYS[AHMED] ?? {};
const ANNUAL_DAYS = DEFAULT_LEAVE_POLICY.annual.days;
const THIS_YEAR = sampleBalances(ANNUAL_DAYS, AHMED_USED);
/** What is left of this year joins next year's days (the three-year account). */
const LEFT_THIS_YEAR = THIS_YEAR.find((balance) => balance.type === 'annual')?.remainingDays ?? 0;

/** Ahmed's balances: this leave year as seeded, next year untouched. */
export const AHMED_FORM_OPTIONS: LeaveFormOptions = {
  today: DEMO_TODAY,
  calendar: LEAVE_CALENDAR,
  policy: DEFAULT_LEAVE_POLICY,
  joinedOn: EMPLOYEES.find((employee) => employee.key === AHMED)?.joinedOn ?? DEMO_TODAY,
  gender: 'male',
  annual: {
    years: [
      { year: YEARS[0], credit: ANNUAL_DAYS, used: ANNUAL_DAYS - LEFT_THIS_YEAR },
      { year: YEARS[1], credit: ANNUAL_DAYS, used: 0 },
    ],
    firstYear: YEARS[0],
    settleWithinYears: DEFAULT_LEAVE_POLICY.settleWithinYears,
  },
  balances: [
    ...THIS_YEAR.map((balance) => ({ ...balance, year: YEARS[0] })),
    ...sampleBalances(ANNUAL_DAYS + LEFT_THIS_YEAR, {}).map((balance) => ({
      ...balance,
      year: YEARS[1],
    })),
  ],
  usage: {
    casualDays: [{ year: YEARS[0], days: AHMED_USED.casual ?? 0 }],
    childbirthTimes: 0,
    hajjTimes: 0,
    maternityTimes: 0,
  },
  warnings: [],
  toSettle: 0,
  approver: MANAGER_APPROVES,
  attachmentsAllowed: true,
};
