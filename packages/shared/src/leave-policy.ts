// A company's leave policy: the values it chose, each checked against LEGAL_BASELINE so it can be more generous to
// the worker but never less. Replaces the old per-type allowances (21 / 15 / 6) and the carry-over switch.
import { z } from 'zod';
import { LEGAL_BASELINE, meetsLegalMinimum, type LegalRule } from './legal-baseline.js';

/** The message of a value the law does not allow; the form adds the article and the legal value. */
export const BELOW_LEGAL_MINIMUM = 'below_legal_minimum';
/** Upper bound for any day count a form accepts, to catch typing slips. */
export const MAX_POLICY_DAYS = 120;
export const MAX_NOTICE_DAYS = 30;
const MONTHS_PER_YEAR = 12;
const MAX_POLICY_MONTHS = 12;
const MAX_POLICY_TIMES = 10;
const MAX_POLICY_YEARS = 10;

const { annual, casual, taking, exam, childbirth, hajj, maternity } = LEGAL_BASELINE;

/** Every policy value that has a legal minimum, by its path in the policy. */
export const LEAVE_POLICY_RULES = {
  'annual.firstYearDays': annual.firstYearDays,
  'annual.days': annual.days,
  'annual.seniorDays': annual.seniorDays,
  'annual.disabilityDays': annual.disabilityDays,
  'annual.hardshipExtraDays': annual.hardshipExtraDays,
  'annual.minServiceMonths': annual.minServiceMonths,
  'casual.maxDaysPerYear': casual.maxDaysPerYear,
  'casual.maxDaysPerRequest': casual.maxDaysPerRequest,
  settleWithinYears: taking.settleWithinYears,
  'exam.noticeDays': exam.noticeDays,
  'childbirth.maxTimes': childbirth.maxTimes,
  'hajj.calendarDays': hajj.calendarDays,
  'maternity.months': maternity.months,
  'maternity.maxTimes': maternity.maxTimes,
} as const satisfies Record<string, LegalRule>;
export type LeavePolicyField = keyof typeof LEAVE_POLICY_RULES;

/** A whole number in [min, max] that is at least as generous as the law. */
const legal = (rule: LegalRule, max: number, min = 0) =>
  z
    .number()
    .int()
    .min(min)
    .max(max)
    .refine((value) => meetsLegalMinimum(value, rule), { error: BELOW_LEGAL_MINIMUM });

export const leavePolicySchema = z.object({
  annual: z.object({
    firstYearDays: legal(annual.firstYearDays, MAX_POLICY_DAYS),
    days: legal(annual.days, MAX_POLICY_DAYS),
    seniorDays: legal(annual.seniorDays, MAX_POLICY_DAYS),
    disabilityDays: legal(annual.disabilityDays, MAX_POLICY_DAYS),
    hardshipExtraDays: legal(annual.hardshipExtraDays, MAX_POLICY_DAYS),
    /** Annual (and casual) leave can be taken from this many months of service; a company may allow it sooner. */
    minServiceMonths: legal(annual.minServiceMonths, MAX_POLICY_MONTHS),
  }),
  casual: z.object({
    maxDaysPerYear: legal(casual.maxDaysPerYear, MAX_POLICY_DAYS),
    maxDaysPerRequest: legal(casual.maxDaysPerRequest, MAX_POLICY_DAYS),
  }),
  /** Unused annual leave stays usable this many leave years; older days must be settled (Art. 125). */
  settleWithinYears: legal(taking.settleWithinYears, MAX_POLICY_YEARS, 1),
  /** 1 = January. The leave year runs from the first of this month. */
  leaveYearStartMonth: z.number().int().min(1).max(MONTHS_PER_YEAR),
  exam: z.object({ noticeDays: legal(exam.noticeDays, MAX_POLICY_DAYS) }),
  childbirth: z.object({ maxTimes: legal(childbirth.maxTimes, MAX_POLICY_TIMES) }),
  hajj: z.object({ calendarDays: legal(hajj.calendarDays, MAX_POLICY_DAYS) }),
  maternity: z.object({
    months: legal(maternity.months, MAX_POLICY_MONTHS),
    maxTimes: legal(maternity.maxTimes, MAX_POLICY_TIMES),
  }),
  /** The company's own notice periods in calendar days (leave-notice.ts). They are not rules of the law. */
  notice: z.object({
    annualDaysBefore: z.number().int().min(0).max(MAX_NOTICE_DAYS),
    casualDaysBefore: z.number().int().min(0).max(MAX_NOTICE_DAYS),
    sickDaysAfter: z.number().int().min(0).max(MAX_NOTICE_DAYS),
  }),
});
export type LeavePolicy = z.infer<typeof leavePolicySchema>;

/** The legal values themselves: what a new company starts with. */
export const DEFAULT_LEAVE_POLICY: LeavePolicy = {
  annual: {
    firstYearDays: annual.firstYearDays.value,
    days: annual.days.value,
    seniorDays: annual.seniorDays.value,
    disabilityDays: annual.disabilityDays.value,
    hardshipExtraDays: annual.hardshipExtraDays.value,
    minServiceMonths: annual.minServiceMonths.value,
  },
  casual: {
    maxDaysPerYear: casual.maxDaysPerYear.value,
    maxDaysPerRequest: casual.maxDaysPerRequest.value,
  },
  settleWithinYears: taking.settleWithinYears.value,
  leaveYearStartMonth: 1,
  exam: { noticeDays: exam.noticeDays.value },
  childbirth: { maxTimes: childbirth.maxTimes.value },
  hajj: { calendarDays: hajj.calendarDays.value },
  maternity: { months: maternity.months.value, maxTimes: maternity.maxTimes.value },
  notice: { annualDaysBefore: 7, casualDaysBefore: 0, sickDaysAfter: 2 },
};

function numberAt(source: unknown, path: string[]): number | undefined {
  let value: unknown = source;
  for (const key of path) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

/**
 * The stored policy as the app uses it: missing or malformed values take the default, and any value below a
 * (newer) LEGAL_BASELINE is lifted to it. A stored policy can never make the rules less generous than the law.
 */
export function normalizeLeavePolicy(stored: unknown): LeavePolicy {
  const policy = structuredClone(DEFAULT_LEAVE_POLICY) as unknown as Record<string, unknown>;
  const visit = (target: Record<string, unknown>, path: string[]) => {
    for (const [key, fallback] of Object.entries(target)) {
      if (typeof fallback === 'object' && fallback !== null) {
        visit(fallback as Record<string, unknown>, [...path, key]);
        continue;
      }
      const field = [...path, key].join('.');
      const value = numberAt(stored, [...path, key]) ?? (fallback as number);
      const rule = (LEAVE_POLICY_RULES as Record<string, LegalRule | undefined>)[field];
      target[key] = rule && !meetsLegalMinimum(value, rule) ? rule.value : value;
    }
  };
  visit(policy, []);
  const parsed = leavePolicySchema.safeParse(policy);
  return parsed.success ? parsed.data : DEFAULT_LEAVE_POLICY;
}
