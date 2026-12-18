// Pure logic of the new-request form: picking a range on the calendar, which days can be picked, what the chosen
// period costs and which rule of Law 14 of 2025 it breaks (pending legal review). The server repeats every check.
import {
  LEAVE_CATALOGUE,
  findLeaveProblem,
  isWorkingDay,
  leaveDays,
  leaveYearOf,
  leaveYearRange,
  needsDocument,
  type IsoDate,
  type LeaveFormOptions,
  type LeavePeriod,
  type LeaveProblem,
  type LeaveTypeKey,
  type LeaveYearBalance,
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

/** A typed end: before the start, it becomes a one-day period on that day. */
export function withTo({ from }: PickedPeriod, to: IsoDate): PickedPeriod {
  return from && to >= from ? { from, to } : { from: to, to };
}

/** Maternity and Hajj leave count calendar days; the other types count working days. */
export function countsCalendarDays(type: LeaveTypeKey): boolean {
  return LEAVE_CATALOGUE[type].counts === 'calendar';
}

/** Leave counted in calendar days may start and end on any day; the rest on a working day. */
export function canPickDay(day: IsoDate, type: LeaveTypeKey, options: LeaveFormOptions): boolean {
  if (day < options.today || day > lastBookableDay(options)) return false;
  return countsCalendarDays(type) || isWorkingDay(day, options.calendar);
}

/** Working days, or calendar days for maternity and Hajj leave. */
export function periodDays(
  type: LeaveTypeKey,
  period: PickedPeriod,
  options: LeaveFormOptions,
): number {
  return period.from && period.to ? leaveDays(type, period, options.calendar) : 0;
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

/** Casual days already taken or asked for in the leave year the period starts in (the form knows this year's). */
export function casualUsedFor({ from }: PickedPeriod, options: LeaveFormOptions): number {
  const thisYear = leaveYear(from || options.today, options) === leaveYear(options.today, options);
  return thisYear ? options.usage.casualDaysThisYear : 0;
}

/** Whether a file can be attached at all, and whether this type cannot be sent without one. */
export function documentRule(
  type: LeaveTypeKey,
  options: LeaveFormOptions,
): { allowed: boolean; required: boolean } {
  const required = needsDocument(type);
  return { allowed: options.attachmentsAllowed || required, required };
}

/**
 * The first rule the request breaks, as the server would answer. Gender is not sent to the browser, so the
 * maternity check for it is left to the server; casual days of a later leave year are counted there too.
 */
export function periodProblem(
  type: LeaveTypeKey,
  period: LeavePeriod,
  options: LeaveFormOptions,
): LeaveProblem | null {
  return findLeaveProblem(type, period, {
    today: options.today,
    calendar: options.calendar,
    policy: options.policy,
    person: { joinedOn: options.joinedOn, gender: null },
    annualAvailable: balanceFor('annual', period, options)?.remainingDays ?? 0,
    usage: { ...options.usage, casualDaysThisYear: casualUsedFor(period, options) },
  });
}
