// The statutory leave minimums HRFlow is based on, with the article each comes from. Pending legal review: see
// docs/LEAVE-LAW.md for the official text behind every value and the open questions. Private sector only.
// This is the only place these numbers are written; policies, checks and messages read them from here.

/** Which way a company may move a value: more days of leave, or a shorter notice / settlement period. */
export type GenerousDirection = 'higher' | 'lower';

export interface LegalRule {
  /** The article in Law 14 of 2025 (or "148/2019 76" style for other laws). */
  article: string;
  /** The statutory value. */
  value: number;
  /** A company policy may move the value this way, never the other. */
  generous: GenerousDirection;
}

const rule = (
  article: string,
  value: number,
  generous: GenerousDirection = 'higher',
): LegalRule => ({
  article,
  value,
  generous,
});

export const LEGAL_BASELINE = {
  /** Bumped whenever a value or reading changes, so stored policies can say which baseline they were checked against. */
  version: '14/2025-r1',
  law: { number: 14, year: 2025 },
  /** Promulgation Article 13: the first of the month after 90 days from publication (Gazette, 3 May 2025). */
  effectiveFrom: '2025-09-01',
  reviewStatus: 'pending_legal_review',
  annual: {
    firstYearDays: rule('124', 15),
    days: rule('124', 21),
    seniorDays: rule('124', 30),
    /** Ten full years with one or more employers. */
    seniorServiceYears: rule('124', 10, 'lower'),
    /** "Whose age exceeded fifty": read as from the 50th birthday (needs legal review). */
    seniorAge: rule('124', 50, 'lower'),
    disabilityDays: rule('124', 45),
    /** Hazardous, unhealthy or remote work, as set by the competent minister. */
    hardshipExtraDays: rule('124', 7),
    /** Leave starts once this many months were served with the employer; the first year is prorated. */
    minServiceMonths: rule('124', 6, 'lower'),
  },
  taking: {
    minDaysPerYear: rule('125', 15),
    minConsecutiveDays: rule('125', 6),
    /** The employer settles the balance (days or their cash value) every this many years at most. */
    settleWithinYears: rule('125', 3, 'lower'),
  },
  exam: {
    /** Paid exam leave for the actual exam days, not taken from annual leave. */
    noticeDays: rule('126', 10, 'lower'),
  },
  casual: {
    maxDaysPerYear: rule('128', 7),
    maxDaysPerRequest: rule('128', 2),
  },
  childbirth: {
    /** Paid, not taken from annual leave. */
    days: rule('128', 1),
    maxTimes: rule('128', 3),
  },
  hajj: {
    minContinuousServiceYears: rule('130', 5, 'lower'),
    /** "One month", counted as 30 calendar days (needs legal review). */
    calendarDays: rule('130', 30),
    maxTimes: rule('130', 1),
  },
  maternity: {
    months: rule('54', 4),
    minDaysAfterBirth: rule('54', 45),
    maxTimes: rule('54', 3),
  },
} as const;

/** True when `value` is at least as generous to the worker as the law's value. */
export function meetsLegalMinimum(value: number, legal: LegalRule): boolean {
  return legal.generous === 'higher' ? value >= legal.value : value <= legal.value;
}

/** Open questions listed in docs/LEAVE-LAW.md; shown next to the leave policy so nobody mistakes it for advice. */
export const LEGAL_REVIEW_ITEMS = [
  'annual.seniorAge',
  'annual.proration',
  'annual.hardship',
  'holidayPay',
  'hajj.calendarDays',
  'sickPay',
  'childbirth.translation',
  'maternity.months',
] as const;
export type LegalReviewItem = (typeof LEGAL_REVIEW_ITEMS)[number];
