// The rules a leave request must pass, shared by the form (live preview) and the server (final word), and the
// warnings that never block. Based on Law 14 of 2025 (pending legal review); numbers come from the company policy,
// which is never below LEGAL_BASELINE. Each day of a request counts against the leave year it falls in.
import type { Gender, LeaveTypeKey } from './domain.js';
import { LEAVE_CATALOGUE } from './leave-catalogue.js';
import { ledgerCovers, type AnnualLedger } from './leave-accumulation.js';
import {
  daysOfYear,
  splitLeaveDays,
  totalDays,
  type LeavePeriod,
  type LeaveYearDays,
} from './leave-days.js';
import { LEGAL_BASELINE } from './legal-baseline.js';
import type { LeavePolicy } from './leave-policy.js';
import { earliestStart } from './leave-notice.js';
import { addDays, addMonths, completedMonths } from './leave-year.js';
import type { IsoDate, WorkCalendar } from './working-days.js';

export const MIN_LEAVE_REASON_LENGTH = 3;
export const MAX_LEAVE_REASON_LENGTH = 1000;
export const MAX_COMMENT_LENGTH = 2000;
/** Longest range one request may cover, in calendar days. */
export const MAX_LEAVE_RANGE_DAYS = 366;

const YEAR_LENGTH = 4;
const MILLISECONDS_PER_DAY = 86_400_000;
const MONTHS_PER_YEAR = 12;

/** The calendar year of an ISO date. */
export function yearOf(date: IsoDate): number {
  return Number(date.slice(0, YEAR_LENGTH));
}

/** True when the range is in order and no longer than one request may be. */
export function isValidLeaveRange({ from, to }: LeavePeriod): boolean {
  if (to < from) return false;
  const span = Date.parse(to) - Date.parse(from);
  return span / MILLISECONDS_PER_DAY < MAX_LEAVE_RANGE_DAYS;
}

/** A request of this type must come with a document (medical certificate or proof of the exam). */
export function needsDocument(type: LeaveTypeKey): boolean {
  return LEAVE_CATALOGUE[type].requiresDocument;
}

export const LEAVE_PROBLEMS = [
  'LEAVE_IN_PAST',
  'NO_WORKING_DAYS',
  'SERVICE_TOO_SHORT',
  'INSUFFICIENT_BALANCE',
  'CASUAL_TOO_LONG',
  'CASUAL_YEAR_LIMIT',
  'CHILDBIRTH_TOO_LONG',
  'CHILDBIRTH_LIMIT',
  'EXAM_NOTICE',
  'HAJJ_SERVICE',
  'HAJJ_LIMIT',
  'HAJJ_TOO_LONG',
  'MATERNITY_NOT_ELIGIBLE',
  'MATERNITY_GENDER_MISSING',
  'MATERNITY_LIMIT',
  'MATERNITY_TOO_LONG',
] as const;
export type LeaveProblem = (typeof LEAVE_PROBLEMS)[number];

/** What the person has already used; pending requests count, drafts and rejected ones do not. */
export interface LeaveUsage {
  /** Casual days in each leave year. */
  casualDays: readonly LeaveYearDays[];
  /** Requests during the whole service with this employer. */
  childbirthTimes: number;
  hajjTimes: number;
  maternityTimes: number;
}

export interface LeaveRequestContext {
  /** Today in the company's time zone. */
  today: IsoDate;
  calendar: WorkCalendar;
  policy: LeavePolicy;
  person: { joinedOn: IsoDate; gender: Gender | null };
  /** The annual account, for annual leave and the casual leave taken from it. */
  annual: AnnualLedger;
  usage: LeaveUsage;
}

type Check = (
  period: LeavePeriod,
  /** All its days, and the same days by leave year. */
  days: number,
  context: LeaveRequestContext,
  parts: readonly LeaveYearDays[],
) => LeaveProblem | null;

/** The first day annual and casual leave can be taken (Art. 124: after six months, or the company's shorter wait). */
export function annualLeaveFrom(joinedOn: IsoDate, policy: LeavePolicy): IsoDate {
  return addMonths(joinedOn, policy.annual.minServiceMonths);
}

const tooEarly = (from: IsoDate, { person, policy }: LeaveRequestContext) =>
  from < annualLeaveFrom(person.joinedOn, policy);

const annualCheck: Check = ({ from }, _days, context, parts) => {
  if (tooEarly(from, context)) return 'SERVICE_TOO_SHORT';
  return ledgerCovers(context.annual, parts) ? null : 'INSUFFICIENT_BALANCE';
};

const casualCheck: Check = ({ from }, days, context, parts) => {
  const { policy, usage, annual } = context;
  if (tooEarly(from, context)) return 'SERVICE_TOO_SHORT';
  if (days > policy.casual.maxDaysPerRequest) return 'CASUAL_TOO_LONG';
  const overYear = (part: LeaveYearDays) =>
    daysOfYear(usage.casualDays, part.year) + part.days > policy.casual.maxDaysPerYear;
  if (parts.some(overYear)) return 'CASUAL_YEAR_LIMIT';
  return ledgerCovers(annual, parts) ? null : 'INSUFFICIENT_BALANCE';
};

const childbirthCheck: Check = (_period, days, { policy, usage }) => {
  if (days > LEGAL_BASELINE.childbirth.days.value) return 'CHILDBIRTH_TOO_LONG';
  return usage.childbirthTimes >= policy.childbirth.maxTimes ? 'CHILDBIRTH_LIMIT' : null;
};

const examCheck: Check = ({ from }, _days, { today, policy }) =>
  from < addDays(today, policy.exam.noticeDays) ? 'EXAM_NOTICE' : null;

const hajjCheck: Check = ({ from }, days, { policy, person, usage }) => {
  const months = completedMonths(person.joinedOn, from);
  if (months < LEGAL_BASELINE.hajj.minContinuousServiceYears.value * MONTHS_PER_YEAR)
    return 'HAJJ_SERVICE';
  if (usage.hajjTimes >= LEGAL_BASELINE.hajj.maxTimes.value) return 'HAJJ_LIMIT';
  return days > policy.hajj.calendarDays ? 'HAJJ_TOO_LONG' : null;
};

const maternityCheck: Check = ({ from, to }, _days, { policy, person, usage }) => {
  if (person.gender === null) return 'MATERNITY_GENDER_MISSING';
  if (person.gender !== 'female') return 'MATERNITY_NOT_ELIGIBLE';
  if (usage.maternityTimes >= policy.maternity.maxTimes) return 'MATERNITY_LIMIT';
  return to > addDays(addMonths(from, policy.maternity.months), -1) ? 'MATERNITY_TOO_LONG' : null;
};

const TYPE_CHECKS: Partial<Record<LeaveTypeKey, Check>> = {
  annual: annualCheck,
  casual: casualCheck,
  childbirth: childbirthCheck,
  exam: examCheck,
  hajj: hajjCheck,
  maternity: maternityCheck,
};

/** The first rule the request breaks, or null. Exam notice and the day count come before balances. */
export function findLeaveProblem(
  type: LeaveTypeKey,
  period: LeavePeriod,
  context: LeaveRequestContext,
): LeaveProblem | null {
  if (period.from < earliestStart(type, context.today, context.policy)) return 'LEAVE_IN_PAST';
  const parts = splitLeaveDays(type, period, context.calendar, context.policy.leaveYearStartMonth);
  const days = totalDays(parts);
  if (days === 0) return 'NO_WORKING_DAYS';
  return TYPE_CHECKS[type]?.(period, days, context, parts) ?? null;
}

export const LEAVE_WARNINGS = [
  'TAKEN_BELOW_MINIMUM',
  'NO_CONSECUTIVE_BLOCK',
  'BALANCE_TO_SETTLE',
] as const;
export type LeaveWarning = (typeof LEAVE_WARNINGS)[number];

export interface TakingRecord {
  /** Annual and casual days approved or pending in the current leave year. */
  takenDays: number;
  /** The longest single annual request (working days) in the current leave year. */
  longestBlock: number;
  /** Days this year's entitlement adds; the yearly minimum is only asked of whoever is owed that much. */
  entitlementDays: number;
  /** Unused days older than the settlement window. */
  toSettle: number;
}

/** Art. 125 reminders: they never block a request. */
export function leaveWarnings(record: TakingRecord): LeaveWarning[] {
  const { minDaysPerYear, minConsecutiveDays } = LEGAL_BASELINE.taking;
  const owed = record.entitlementDays >= minDaysPerYear.value;
  return [
    ...(owed && record.takenDays < minDaysPerYear.value ? ['TAKEN_BELOW_MINIMUM' as const] : []),
    ...(owed && record.longestBlock < minConsecutiveDays.value
      ? ['NO_CONSECUTIVE_BLOCK' as const]
      : []),
    ...(record.toSettle > 0 ? ['BALANCE_TO_SETTLE' as const] : []),
  ];
}
