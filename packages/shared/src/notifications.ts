// Notification contract. A notification is stored as a message key plus parameters, so the web app writes the
// sentence in the reader's language; names are resolved by the server and never stored in the row.
import { z } from 'zod';
import { bilingualSchema } from './common-schemas.js';
import { leaveTypeKeySchema, notificationToneSchema } from './domain.js';

export const NOTIFICATION_LIST_LIMIT = 50;

export const NOTIFICATION_KEYS = [
  'attendance.checkInReminder',
  'attendance.checkedIn',
  'attendance.lateCheckIn',
  'leave.submitted',
  'leave.approved',
  'leave.rejected',
  'leave.commented',
  'leave.withdrawn',
  /** To whoever decides it: waiting for two days, or starting tomorrow. */
  'leave.reminderWaiting',
  'leave.reminderStarting',
  /** To the Company Admins: it has started and nobody decided it. */
  'leave.startedUndecided',
  'employees.joined',
  /** Before Law 14 of 2025: one leave type's yearly days changed. Kept so old notices still read. */
  'policy.leaveUpdated',
  'policy.leaveRulesUpdated',
  'reports.monthlyReady',
  /** To its owner once the month is approved; never with an amount. */
  'payroll.payslipReady',
] as const;
export const notificationKeySchema = z.enum(NOTIFICATION_KEYS);
export type NotificationKey = z.infer<typeof notificationKeySchema>;

export const notificationParamsSchema = z.object({
  leaveType: leaveTypeKeySchema.optional(),
  requestCode: z.string().optional(),
  /** HH:MM in the company's time zone. */
  time: z.string().optional(),
  deadline: z.string().optional(),
  count: z.number().int().optional(),
  days: z.number().int().optional(),
  /** YYYY-MM, with the month's attendance rate in percent. */
  month: z.string().optional(),
  rate: z.number().optional(),
});
export type NotificationParams = z.infer<typeof notificationParamsSchema>;

export const notificationItemSchema = z.object({
  id: z.uuid(),
  messageKey: notificationKeySchema,
  params: notificationParamsSchema,
  actorName: bilingualSchema.nullable(),
  tone: notificationToneSchema,
  /** The leave request it is about; `own` decides between "My requests" and "Approvals". */
  request: z.object({ id: z.uuid(), own: z.boolean() }).nullable(),
  at: z.iso.datetime(),
  read: z.boolean(),
});
export type NotificationItem = z.infer<typeof notificationItemSchema>;

export const notificationListSchema = z.object({ items: z.array(notificationItemSchema) });
export type NotificationList = z.infer<typeof notificationListSchema>;

export const unreadCountSchema = z.object({ unread: z.number().int().min(0) });
export type UnreadCount = z.infer<typeof unreadCountSchema>;
