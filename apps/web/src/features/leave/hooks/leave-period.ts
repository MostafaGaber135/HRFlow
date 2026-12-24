// Pure logic of the new-request form: picking a range on the calendar, which days can be picked, what the chosen
// period costs and which rule of Law 14 of 2025 it breaks (pending legal review). The server repeats every check.
import {
  LEAVE_CATALOGUE,
  annualLeaveFrom,
  daysOfYear,
  earliestStart,
  findLeaveProblem,
  isWorkingDay,
  leaveImpact,
  leaveYearOf,
  leaveYearRange,
  needsDocument,
  splitLeaveDays,
  totalDays,
  usesAnnualBalance,
  type BalanceImpact,
  type IsoDate,
  type LeaveFormOptions,
  type LeavePeriod,
  type LeaveProblem,
  type LeaveTypeKey,
  type LeaveYearBalance,
  type LeaveYearDays,
} from '@hrflow/shared';

/** Both are '' while nothing is picked; `to` equals `from` until a later day is picked. */
export interface PickedPeriod {
  from: IsoDate;
  to: IsoDate;
}

/** A balance with a limit: annual and casual leave. */
export type LimitedBalance = LeaveYearBalance & { totalDays: number; remainingDays: number };

/** First click starts a period, a later day ends it; any other click starts over. */
export function pickDay({ from, to }: PickedPeriod, day: IsoDate): PickedPeriod {
  const open = from !== '' && from === to;
  return open && day > from ? { from, to: day } : { from: day, to: day };
}

function leaveYear(date: IsoDate, { policy }: LeaveFormOptions): number {
  return leaveYearOf(date, policy.leaveYearStartMonth);
}

/** The last day a request may reach: the end of the next leave year, as on the calendar. */
export function lastBookableDay(options: LeaveFormOptions): IsoDate {
  const next = leaveYear(options.today, options) + 1;
  return leaveYearRange(next, options.policy.leaveYearStartMonth).end;
}

/** A typed start: the end moves along when it would come first. */
export function withFrom({ to }: PickedPeriod, from: IsoDate): PickedPeriod {
  return { from, to: to && to >= from ? to : from };
}

/** A typed end: before the start, it becomes a one-day period on that day. An unfinished one keeps the start. */
export function withTo({ from }: PickedPeriod, to: IsoDate): PickedPeriod {
  if (!to) return { from, to };
  return from && to >= from ? { from, to } : { from: to, to };
}

/** For annual and casual leave before its first day (Art. 124): that day. Null once the picked start reaches it. */
export function annualStartFor(
  type: LeaveTypeKey,
  { from }: PickedPeriod,
  { today, joinedOn, policy }: LeaveFormOptions,
): IsoDate | null {
  if (!usesAnnualBalance(type)) return null;
  const start = annualLeaveFrom(joinedOn, policy);
  return (from || today) < start ? start : null;
}

/** Maternity and Hajj leave count calendar days; the other types count working days. */
export function countsCalendarDays(type: LeaveTypeKey): boolean {
  return LEAVE_CATALOGUE[type].counts === 'calendar';
}

/** Leave counted in calendar days may start and end on any day; the rest on a working day. */
export function canPickDay(day: IsoDate, type: LeaveTypeKey, options: LeaveFormOptions): boolean {
  if (day < earliestStart(type, options.today, options.policy) || day > lastBookableDay(options))
    return false;
  return countsCalendarDays(type) || isWorkingDay(day, options.calendar);
}

/** The period's days in each leave year it touches; nothing while no period is picked. */
export function periodParts(
  type: LeaveTypeKey,
  period: PickedPeriod,
  { calendar, policy }: LeaveFormOptions,
): LeaveYearDays[] {
  if (!period.from || !period.to) return [];
  return splitLeaveDays(type, period, calendar, policy.leaveYearStartMonth);
}

/** Working days, or calendar days for maternity and Hajj leave. */
export function periodDays(
  type: LeaveTypeKey,
  period: PickedPeriod,
  options: LeaveFormOptions,
): number {
  return totalDays(periodParts(type, period, options));
}

/** What approving the period would do to each leave year, as the approver will see it. */
export function periodImpact(
  type: LeaveTypeKey,
  period: PickedPeriod,
  options: LeaveFormOptions,
): BalanceImpact[] {
  const parts = periodParts(type, period, options);
  return leaveImpact(type, parts, options.annual, options.usage.casualDays, options.policy);
}

/** The limited balance a period is charged to, in the leave year it starts in; undefined for the other types. */
export function balanceFor(
  type: LeaveTypeKey,
  { from }: PickedPeriod,
  options: LeaveFormOptions,
): LimitedBalance | undefined {
  const year = leaveYear(from || options.today, options);
  const found = options.balances.find((balance) => balance.type === type && balance.year === year);
  return found && found.totalDays !== null && found.remainingDays !== null
    ? { ...found, totalDays: found.totalDays, remainingDays: found.remainingDays }
    : undefined;
}

/** Casual days already taken or asked for in the leave year the period starts in. */
export function casualUsedFor({ from }: PickedPeriod, options: LeaveFormOptions): number {
  return daysOfYear(options.usage.casualDays, leaveYear(from || options.today, options));
}

/** Whether a file can be attached at all, and whether this type cannot be sent without one. */
export function documentRule(
  type: LeaveTypeKey,
  options: LeaveFormOptions,
): { allowed: boolean; required: boolean } {
  const required = needsDocument(type);
  return { allowed: options.attachmentsAllowed || required, required };
}

/** The first rule the request breaks, worked out exactly as the server does. */
export function periodProblem(
  type: LeaveTypeKey,
  period: LeavePeriod,
  { today, calendar, policy, joinedOn, gender, annual, usage }: LeaveFormOptions,
): LeaveProblem | null {
  const person = { joinedOn, gender };
  return findLeaveProblem(type, period, { today, calendar, policy, person, annual, usage });
}
