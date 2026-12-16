// Which notifications a person wants in the app and by e-mail. Everything is on until they switch it off.
import { z } from 'zod';
import type { NotificationKey } from './notifications.js';

export const NOTIFICATION_TOPICS = [
  'leaveSubmitted',
  'leaveDecision',
  'monthlyReport',
  'attendanceReminder',
] as const;
export type NotificationTopic = (typeof NOTIFICATION_TOPICS)[number];

const channelsSchema = z.object({ inApp: z.boolean(), email: z.boolean() });
export const notificationPreferencesSchema = z.object({
  leaveSubmitted: channelsSchema,
  leaveDecision: channelsSchema,
  monthlyReport: channelsSchema,
  attendanceReminder: channelsSchema,
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

const ALL_ON = { inApp: true, email: true };
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  leaveSubmitted: ALL_ON,
  leaveDecision: ALL_ON,
  monthlyReport: ALL_ON,
  attendanceReminder: ALL_ON,
};

/** The other notifications have no e-mail and cannot be switched off. */
export const TOPIC_BY_NOTIFICATION: Partial<Record<NotificationKey, NotificationTopic>> = {
  'leave.submitted': 'leaveSubmitted',
  'leave.approved': 'leaveDecision',
  'leave.rejected': 'leaveDecision',
  'reports.monthlyReady': 'monthlyReport',
  'attendance.checkInReminder': 'attendanceReminder',
};

/** Reads what is stored; anything missing or damaged counts as "on". */
export function readNotificationPreferences(stored: unknown): NotificationPreferences {
  const merged = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(stored as object | null) };
  return notificationPreferencesSchema.catch(DEFAULT_NOTIFICATION_PREFERENCES).parse(merged);
}
