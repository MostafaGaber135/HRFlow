// Default company policy values from the design (Nile Tech Solutions sample).
// Used when a company is created and by the seed; per-company values live in the database.
import type { LeaveTypeKey } from './domain.js';

export const DEFAULT_TIME_ZONE = 'Africa/Cairo';
export const DEFAULT_WORK_START = '09:00';
export const DEFAULT_WORK_END = '17:00';
export const GRACE_PERIOD_MINUTES = 15;
export const DAILY_TARGET_HOURS = 8;
export const DEFAULT_GEOFENCE_RADIUS_METERS = 150;
export const DEFAULT_CARRY_OVER_MAX_DAYS = 5;

/** Sunday to Thursday, as JavaScript weekday numbers (0 = Sunday ... 6 = Saturday). */
export const DEFAULT_WORKING_WEEKDAYS: readonly number[] = [0, 1, 2, 3, 4];

/** Yearly allowance in working days; `null` means not limited (unpaid leave). */
export const DEFAULT_LEAVE_ALLOWANCE_DAYS: Record<LeaveTypeKey, number | null> = {
  annual: 21,
  sick: 15,
  casual: 6,
  unpaid: null,
};
