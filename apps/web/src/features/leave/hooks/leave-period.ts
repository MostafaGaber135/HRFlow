// Pure date logic of the new-request form: picking a range on the calendar, which days can be picked, and what
// the chosen period costs. The server repeats every check on submit.
import {
  countWorkingDays,
  isWorkingDay,
  needsAttachment,
  yearOf,
  type IsoDate,
  type LeaveFormOptions,
  type LeaveTypeKey,
  type LeaveYearBalance,
} from '@hrflow/shared';

/** Both are '' while nothing is picked; `to` equals `from` until a later day is picked. */
export interface PickedPeriod {
  from: IsoDate;
  to: IsoDate;
}

/** First click starts a period, a later day ends it; any other click starts over. */
export function pickDay({ from, to }: PickedPeriod, day: IsoDate): PickedPeriod {
  const open = from !== '' && from === to;
  return open && day > from ? { from, to: day } : { from: day, to: day };
}

export function canPickDay(day: IsoDate, { today, calendar }: LeaveFormOptions): boolean {
  return day >= today && yearOf(day) <= yearOf(today) + 1 && isWorkingDay(day, calendar);
}

export function periodDays(period: PickedPeriod, options: LeaveFormOptions): number {
  return period.from && period.to ? countWorkingDays(period.from, period.to, options.calendar) : 0;
}

/** The balance a period is charged to: the year it starts in. Undefined for leave without a limit. */
export function balanceFor(
  type: LeaveTypeKey,
  { from }: PickedPeriod,
  options: LeaveFormOptions,
): LeaveYearBalance | undefined {
  const year = yearOf(from || options.today);
  return options.balances.find((balance) => balance.type === type && balance.year === year);
}

/** Whether the company asks for a file with this type at all, and whether this period is long enough to need it. */
export function attachmentRule(
  type: LeaveTypeKey,
  period: PickedPeriod,
  options: LeaveFormOptions,
): { requiredForType: boolean; needed: boolean } {
  const requiredForType =
    options.attachmentsAllowed && options.attachmentRequiredTypes.includes(type);
  return { requiredForType, needed: needsAttachment(requiredForType, periodDays(period, options)) };
}
