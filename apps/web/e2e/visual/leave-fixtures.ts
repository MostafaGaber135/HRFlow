// The sample company's leave requests as the leave API would return them on the demo morning: Ahmed's own list
// and form options, Sara's queue, and any request in full. Reasons are free text, so they follow the locale.
import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LEAVE_ALLOWANCE_DAYS,
  DEFAULT_TIME_ZONE,
  HOME_BALANCE_TYPES,
  countWorkingDays,
  zonedTimeToUtc,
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
} from '../../../api/prisma/seed/sample-data';
import { sampleEmployeeId } from './employee-fixtures';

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
    days: countWorkingDays(from, to, LEAVE_CALENDAR),
    createdAt: eventAt(request, 'created') ?? '',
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

export function saraApprovals(locale: SampleLocale): PendingApprovals {
  const items = LEAVE_REQUESTS.filter((request) => request.status === 'pending')
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((request) => ({
      ...summaryOf(request),
      employee: personOf(request.employeeKey),
      reason: request.reason[locale],
      attachmentName: request.attachmentName,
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
  return {
    ...summaryOf(request),
    employee: personOf(request.employeeKey),
    lineManager: actorOf(MANAGER),
    reason: request.reason[locale],
    submittedAt: eventAt(request, 'submitted') ?? null,
    attachment: request.attachmentName
      ? { name: request.attachmentName, downloadable: false }
      : null,
    decision: decidedAt ? { by: actorOf(MANAGER), at: decidedAt } : null,
    comments: request.comments.map((comment, index) => ({
      id: `00000000-0000-4001-b000-${String(index).padStart(12, '0')}`,
      author: actorOf(comment.byKey),
      body: comment.text[locale],
      at: instantOf(comment.at),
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
    },
  };
}

/** Ahmed's balances: this year as seeded, next year untouched. */
export const AHMED_FORM_OPTIONS: LeaveFormOptions = {
  today: DEMO_TODAY,
  calendar: LEAVE_CALENDAR,
  balances: YEARS.flatMap((year, index) =>
    HOME_BALANCE_TYPES.map((type) => {
      const totalDays = DEFAULT_LEAVE_ALLOWANCE_DAYS[type] ?? 0;
      const usedDays = index === 0 ? (USED_LEAVE_DAYS[AHMED]?.[type] ?? 0) : 0;
      return { year, type, totalDays, usedDays, remainingDays: totalDays - usedDays };
    }),
  ),
  approver: actorOf(MANAGER),
  attachmentsAllowed: true,
  attachmentRequiredTypes: [],
};
