// The home screen's leave summary: the three paid balances for this year and your latest requests.
// Read-only; creating, approving and listing requests in full belong to the leave screens.
import { z } from 'zod';
import { leaveTypeKeySchema, requestStatusSchema } from './domain.js';
import { isoDateSchema } from './working-days.js';

export const HOME_BALANCE_TYPES = ['annual', 'sick', 'casual'] as const;
export const RECENT_REQUESTS_LIMIT = 4;

export const leaveBalanceSchema = z.object({
  type: leaveTypeKeySchema,
  totalDays: z.number().int().min(0),
  usedDays: z.number().int().min(0),
  remainingDays: z.number().int(),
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

export const leaveOverviewSchema = z.object({
  year: z.number().int(),
  balances: z.array(leaveBalanceSchema),
  recent: z.array(recentRequestSchema),
});
export type LeaveOverview = z.infer<typeof leaveOverviewSchema>;
