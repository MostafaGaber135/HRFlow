// The home screen's leave summary: annual, casual and sick leave this leave year, the Art. 125 reminders, and your
// latest requests. Read-only; creating, approving and listing requests in full belong to the leave screens.
import { z } from 'zod';
import { leaveTypeKeySchema, requestStatusSchema } from './domain.js';
import { LEAVE_WARNINGS } from './leave-rules.js';
import { isoDateSchema } from './working-days.js';

export const HOME_BALANCE_TYPES = ['annual', 'casual', 'sick'] as const;
export const RECENT_REQUESTS_LIMIT = 4;

/**
 * One type in one leave year. Annual: `remainingDays` is what can still be taken (older years within the settlement
 * window included). Casual: the yearly cap, also limited by the annual balance it is taken from. A type without a
 * limit (sick, unpaid) has null total and remaining days. Remaining days go below zero when more was taken than
 * there is, and are shown that way.
 */
export const leaveBalanceSchema = z.object({
  type: leaveTypeKeySchema,
  totalDays: z.number().int().min(0).nullable(),
  usedDays: z.number().int().min(0),
  remainingDays: z.number().int().nullable(),
});
export type LeaveBalanceSummary = z.infer<typeof leaveBalanceSchema>;

export const recentRequestSchema = z.object({
  id: z.uuid(),
  code: z.string(),
  type: leaveTypeKeySchema,
  from: isoDateSchema,
  to: isoDateSchema,
  days: z.number().int().min(0),
  status: requestStatusSchema,
});
export type RecentRequest = z.infer<typeof recentRequestSchema>;

export const leaveWarningSchema = z.enum(LEAVE_WARNINGS);

export const leaveOverviewSchema = z.object({
  /** The leave year (named after the calendar year it starts in). */
  year: z.number().int(),
  balances: z.array(leaveBalanceSchema),
  /** The first day annual and casual leave can be taken (Art. 124); null once it has come. */
  annualStartsOn: isoDateSchema.nullable(),
  /** Art. 125 reminders; they never block anything. */
  warnings: z.array(leaveWarningSchema),
  /** Unused annual days older than the settlement window. */
  toSettle: z.number().int().min(0),
  recent: z.array(recentRequestSchema),
});
export type LeaveOverview = z.infer<typeof leaveOverviewSchema>;
