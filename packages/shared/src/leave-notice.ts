// The company's notice periods: how long before annual or casual leave a request is on time, and how long after its
// first day a sick note is. They are the company's own settings, not rules of the law. A late request for
// annual or casual leave is accepted; its days may be deducted if nobody approves it. A sick note after its period is not.
import type { LeaveTypeKey } from './domain.js';
import type { LeavePolicy } from './leave-policy.js';
import { addDays } from './leave-year.js';
import type { IsoDate } from './working-days.js';

export type NoticePeriod =
  | { kind: 'before'; days: number }
  | { kind: 'after'; days: number }
  /** The type has no notice period here; exam leave has its own rule, which refuses a late request. */
  | null;

type NoticePolicy = Pick<LeavePolicy, 'notice'>;

/**
 * The first day a request sent today may start on. No leave starts in the past, except sick leave with its document,
 * as far back as the company's notice period for it.
 */
export function earliestStart(
  type: LeaveTypeKey,
  today: IsoDate,
  { notice }: NoticePolicy,
): IsoDate {
  return type === 'sick' ? addDays(today, -notice.sickDaysAfter) : today;
}

export function noticePeriodOf(type: LeaveTypeKey, { notice }: NoticePolicy): NoticePeriod {
  if (type === 'annual') return { kind: 'before', days: notice.annualDaysBefore };
  if (type === 'casual') return { kind: 'before', days: notice.casualDaysBefore };
  return type === 'sick' ? { kind: 'after', days: notice.sickDaysAfter } : null;
}

/** The last day a request for leave from `from` is on time; null when the type has no notice period. */
export function noticeDeadline(
  type: LeaveTypeKey,
  from: IsoDate,
  policy: NoticePolicy,
): IsoDate | null {
  const period = noticePeriodOf(type, policy);
  if (!period) return null;
  return addDays(from, period.kind === 'before' ? -period.days : period.days);
}

export function isLateNotice(
  type: LeaveTypeKey,
  from: IsoDate,
  sentOn: IsoDate,
  policy: NoticePolicy,
): boolean {
  const deadline = noticeDeadline(type, from, policy);
  return deadline !== null && sentOn > deadline;
}
