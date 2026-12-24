// HR's view of one person's annual-leave account (lv.pol): what each leave year added and used, what is left, what
// must be settled, and the manual adjustments, each with its reason. Adjusting never edits used days or requests.
import { z } from 'zod';
import { leavePolicySchema } from './leave-policy.js';
import { leaveBalanceSchema } from './leave-overview.js';
import { leavePersonSchema } from './leave-requests.js';
import { isoDateSchema } from './working-days.js';

export const MIN_ADJUSTMENT_REASON_LENGTH = 3;
export const MAX_ADJUSTMENT_REASON_LENGTH = 500;
/** Largest single adjustment, either way: a typing slip of an extra zero is refused. */
export const MAX_ADJUSTMENT_DAYS = 200;

export const leaveAdjustmentInputSchema = z.object({
  /** The leave year the days belong to, so settling an old year does not touch this year's days. */
  year: z.number().int().min(2000).max(2100),
  /** Positive adds days; negative removes them (settled in cash, a correction). Never zero. */
  days: z
    .number()
    .int()
    .min(-MAX_ADJUSTMENT_DAYS)
    .max(MAX_ADJUSTMENT_DAYS)
    .refine((days) => days !== 0),
  reason: z.string().trim().min(MIN_ADJUSTMENT_REASON_LENGTH).max(MAX_ADJUSTMENT_REASON_LENGTH),
});
export type LeaveAdjustmentInput = z.infer<typeof leaveAdjustmentInputSchema>;

export const leaveAdjustmentSchema = leaveAdjustmentInputSchema.extend({
  id: z.uuid(),
  by: leavePersonSchema.nullable(),
  at: z.iso.datetime(),
});
export type LeaveAdjustment = z.infer<typeof leaveAdjustmentSchema>;

export const entitlementTierSchema = z.enum([
  'none',
  'firstYear',
  'standard',
  'senior',
  'disability',
]);

/** How a first year's days were worked out: tierDays × months ÷ 12, rounded up, plus the hardship days. */
export const prorationSchema = z.object({
  tierDays: z.number().int(),
  months: z.number().int(),
  hardshipDays: z.number().int(),
});
export type Proration = z.infer<typeof prorationSchema>;

export const leaveAccountYearSchema = z.object({
  year: z.number().int(),
  /** Days the entitlement gives (or the balance the year had before the switch, if more). */
  entitlementDays: z.number().int(),
  tier: entitlementTierSchema,
  /** Null when the year's days are not prorated. */
  proration: prorationSchema.nullable(),
  /** Days carried in from before the switch to the three-year account. */
  carriedOverDays: z.number().int(),
  adjustedDays: z.number().int(),
  usedDays: z.number().int(),
  /** The current year also carries what was taken beyond every credit, so it can be below zero. */
  leftDays: z.number().int(),
  expired: z.boolean(),
});
export type LeaveAccountYear = z.infer<typeof leaveAccountYearSchema>;

export const leaveAccountSchema = z.object({
  currentYear: z.number().int(),
  /** The first day annual leave can be taken (Art. 124); null once it has come. */
  annualStartsOn: isoDateSchema.nullable(),
  available: z.number().int(),
  toSettle: z.number().int(),
  overdrawn: z.number().int(),
  years: z.array(leaveAccountYearSchema),
  adjustments: z.array(leaveAdjustmentSchema),
});
export type LeaveAccountView = z.infer<typeof leaveAccountSchema>;

/** A person's own leave picture (My balances): the same account HR sees, without HR's adjustment notes. */
export const myLeaveBalancesSchema = z.object({
  today: isoDateSchema,
  year: z.number().int(),
  joinedOn: isoDateSchema,
  /** Completed months with this employer until today. */
  serviceMonths: z.number().int().min(0),
  /** The first day annual and casual leave can be taken (Art. 124). */
  annualFrom: isoDateSchema,
  /** This leave year's tier. */
  tier: entitlementTierSchema,
  account: leaveAccountSchema.omit({ adjustments: true, annualStartsOn: true }),
  casual: z.object({
    maxDaysPerYear: z.number().int().min(0),
    maxDaysPerRequest: z.number().int().min(0),
    usedDays: z.number().int().min(0),
  }),
  /** The company's notice periods. */
  notice: leavePolicySchema.shape.notice,
  /** Every leave type this leave year. */
  balances: z.array(leaveBalanceSchema),
});
export type MyLeaveBalances = z.infer<typeof myLeaveBalancesSchema>;
