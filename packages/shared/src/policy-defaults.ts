// Default working hours from the design (Nile Tech Solutions sample); the leave policy defaults are in
// leave-policy.ts. Used when a company is created and by the seed; per-company values live in the database.

export const DEFAULT_TIME_ZONE = 'Africa/Cairo';
export const DEFAULT_WORK_START = '09:00';
export const DEFAULT_WORK_END = '17:00';
export const GRACE_PERIOD_MINUTES = 15;
export const DAILY_TARGET_HOURS = 8;
export const DEFAULT_GEOFENCE_RADIUS_METERS = 150;
/** Sunday to Thursday, as JavaScript weekday numbers (0 = Sunday ... 6 = Saturday): Friday and Saturday off. */
export const DEFAULT_WORKING_WEEKDAYS: readonly number[] = [0, 1, 2, 3, 4];
