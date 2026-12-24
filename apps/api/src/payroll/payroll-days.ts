// Which days of a month count against a person's pay, and why. Reads the day's status from the attendance rules
// (attendance/day-status.ts) and the leave requests as they are; "My month" and the payroll run both use this function,
// so an employee sees exactly the days payroll sees.
import {
  LEAVE_CATALOGUE,
  type IsoDate,
  type LeaveTypeKey,
  type MonthSummary,
  type PayrollDay,
  type PayrollDayReason,
  type PayrollSettings,
  type RequestStatus,
  type WorkCalendar,
} from '@hrflow/shared';
import { dayOffOn, resolveDayStatus } from '../attendance/day-status.js';
import type { AttendanceStatus } from '../generated/prisma/client.js';

export interface MonthRecord {
  date: IsoDate;
  status: AttendanceStatus;
  minutesLate: number;
  workedOnDayOff: boolean;
}

export interface MonthRequest {
  id: string;
  code: string;
  type: LeaveTypeKey;
  status: RequestStatus;
  from: IsoDate;
  to: IsoDate;
  lateNotice: boolean;
  /** For a pending request: the annual balance or the casual cap covers it. */
  covered: boolean;
}

export type DayDecisions = ReadonlyMap<IsoDate, 'deduct' | 'waive'>;

export interface MonthFacts {
  /** The days employed in this month. */
  dates: readonly IsoDate[];
  today: IsoDate;
  /** Null when the person does not check in at all: then nothing is ever absence. */
  trackedFrom: IsoDate | null;
  calendar: WorkCalendar;
  records: readonly MonthRecord[];
  requests: readonly MonthRequest[];
  settings: PayrollSettings;
  decisions?: DayDecisions;
}

export interface MonthDays {
  days: PayrollDay[];
  summary: MonthSummary;
  /** Hundredths of a day, without lateness by the minute. */
  deductedHundredths: number;
}

const WHOLE_DAY = 100;
const LATE_DAY_PERCENT = { off: 0, minutes: 0, quarterDay: 25, halfDay: 50 } as const;
const UNDECIDED: readonly PayrollDayReason[] = ['pendingLate', 'pendingNoBalance'];

const covering = (requests: readonly MonthRequest[], date: IsoDate, status: RequestStatus) =>
  requests.find(
    (request) => request.status === status && date >= request.from && date <= request.to,
  );

/** How much of a day of approved (or awaited) leave is taken off: nothing for paid leave. */
function leaveCut(
  type: LeaveTypeKey,
  settings: PayrollSettings,
): { reason: PayrollDayReason; percent: number } | null {
  if (!LEAVE_CATALOGUE[type].paid) return { reason: 'unpaidLeave', percent: WHOLE_DAY };
  if (type === 'sick' && settings.sickPayPercent < WHOLE_DAY)
    return { reason: 'sickLeave', percent: WHOLE_DAY - settings.sickPayPercent };
  if (type === 'maternity' && settings.maternityPayPercent < WHOLE_DAY)
    return { reason: 'maternityLeave', percent: WHOLE_DAY - settings.maternityPayPercent };
  return null;
}

type Finding = Pick<PayrollDay, 'reason' | 'percent' | 'minutesLate'> & {
  request?: MonthRequest;
  kept?: boolean;
};

const finding = (reason: PayrollDayReason, percent: number, request?: MonthRequest): Finding => ({
  reason,
  percent,
  minutesLate: 0,
  ...(request ? { request } : {}),
});

/** A working day nobody checked in on, without approved leave. */
function unattended(date: IsoDate, { requests, settings }: MonthFacts): Finding {
  const pending = covering(requests, date, 'pending');
  if (!pending) return finding('absent', WHOLE_DAY, covering(requests, date, 'rejected'));
  const cut = leaveCut(pending.type, settings);
  if (cut?.reason === 'unpaidLeave') return finding(cut.reason, cut.percent, pending);
  if (pending.lateNotice) return finding('pendingLate', WHOLE_DAY, pending);
  if (!pending.covered) return finding('pendingNoBalance', WHOLE_DAY, pending);
  return cut
    ? finding(cut.reason, cut.percent, pending)
    : { ...finding('pendingOnTime', 0, pending), kept: true };
}

function lateFinding(record: MonthRecord | undefined, settings: PayrollSettings): Finding | null {
  if (settings.lateness === 'off' || !record || record.minutesLate === 0) return null;
  return {
    reason: 'late',
    percent: LATE_DAY_PERCENT[settings.lateness],
    minutesLate: record.minutesLate,
  };
}

function outcomeOf(
  { reason, kept }: Finding,
  choice: 'deduct' | 'waive' | undefined,
): PayrollDay['outcome'] {
  if (kept) return 'kept';
  if (choice === 'waive') return 'waived';
  return UNDECIDED.includes(reason) && choice !== 'deduct' ? 'undecided' : 'deducted';
}

function toDay(date: IsoDate, found: Finding, decisions: DayDecisions | undefined): PayrollDay {
  const { request, percent, minutesLate } = found;
  const rejected = found.reason === 'absent' && request !== undefined;
  return {
    date,
    reason: rejected ? 'rejectedLeave' : found.reason,
    outcome: outcomeOf(found, decisions?.get(date)),
    percent,
    minutesLate,
    leaveType: request?.type ?? null,
    request: request ? { id: request.id, code: request.code, status: request.status } : null,
  };
}

export function findMonthDays(facts: MonthFacts): MonthDays {
  const { calendar, requests, settings } = facts;
  const records = new Map(facts.records.map((record) => [record.date, record]));
  const summary = { attended: 0, late: 0, minutesLate: 0, absent: 0, leave: 0, daysOffWorked: 0 };
  const days: PayrollDay[] = [];
  const add = (date: IsoDate, found: Finding | null) => {
    if (found) days.push(toDay(date, found, facts.decisions));
  };
  for (const date of facts.dates) {
    const record = records.get(date);
    const approved = covering(requests, date, 'approved');
    // Approved leave explains a day stored as absent.
    const stored = record?.status === 'absent' && approved ? null : (record?.status ?? null);
    const resolved = resolveDayStatus({
      date,
      today: facts.today,
      trackedFrom: facts.trackedFrom ?? '9999-12-31',
      recordStatus: stored,
      onApprovedLeave: approved !== undefined,
      calendar,
    });
    // Leave that was approved counts also for people who do not check in, and before their attendance started.
    const status =
      resolved === 'untracked' && approved && !dayOffOn(date, calendar) ? 'leave' : resolved;
    if (record?.workedOnDayOff) summary.daysOffWorked += 1;
    if (status === 'present' || status === 'late') {
      // Every day with a check-in, a day off worked too, as Home counts them.
      summary.attended += 1;
      if (status === 'late') summary.late += 1;
      summary.minutesLate += record?.minutesLate ?? 0;
      add(date, lateFinding(record, settings));
    } else if (status === 'leave') {
      summary.leave += 1;
      const cut = approved ? leaveCut(approved.type, settings) : null;
      if (cut) add(date, finding(cut.reason, cut.percent, approved));
    } else if (status === 'absent') {
      const found = unattended(date, facts);
      if (found.request?.status !== 'pending') summary.absent += 1;
      add(date, found);
    }
  }
  const deducted = days.filter((day) => day.outcome === 'deducted');
  return {
    days,
    summary,
    deductedHundredths: deducted.reduce((sum, day) => sum + day.percent, 0),
  };
}
