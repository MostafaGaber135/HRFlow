// Attendance contract shared by the API and the web app: check-in location, today's state, the monthly
// calendar, the team table, and the pure geofence and worked-time math both sides need.
import { z } from 'zod';
import { attendanceStatusSchema } from './domain.js';
import { bilingualSchema, departmentFilterSchema, optionalFilter } from './common-schemas.js';
import { isoDateSchema } from './working-days.js';

const EARTH_RADIUS_METERS = 6_371_000;
const DEGREES_TO_RADIANS = Math.PI / 180;
const MILLISECONDS_PER_MINUTE = 60_000;

/** A browser fix worse than this cannot tell inside from outside a typical office zone. */
export const MAX_LOCATION_ACCURACY_METERS = 100;
export const ATTENDANCE_SEARCH_MAX_LENGTH = 100;
export const TEAM_ATTENDANCE_PAGE_SIZE = 500;

export const geoPointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type GeoPoint = z.infer<typeof geoPointSchema>;

/** Where the browser says the person is; needed only while check-in is limited to the office. */
export const locationFixSchema = geoPointSchema.extend({
  accuracyMeters: z.number().positive().max(100_000),
});
export type LocationFix = z.infer<typeof locationFixSchema>;

/** What the browser reports at check-in. The server re-checks the distance and never takes a time from it. */
export const checkInInputSchema = locationFixSchema.partial().extend({
  /** The person knows today is a day off; without it the server refuses such a check-in (DAY_OFF_CONFIRMATION). */
  confirmDayOff: z.boolean().default(false),
});
export type CheckInInput = z.output<typeof checkInInputSchema>;

/** The body is optional; without `confirmEarly` the server refuses an early check-out (EARLY_CHECKOUT_CONFIRMATION). */
export const checkOutInputSchema = z
  .object({ confirmEarly: z.boolean().default(false) })
  .default({ confirmEarly: false });
export type CheckOutInput = z.output<typeof checkOutInputSchema>;

/** Great-circle (haversine) distance in whole meters. */
export function distanceMeters(from: GeoPoint, to: GeoPoint): number {
  const deltaLatitude = (to.latitude - from.latitude) * DEGREES_TO_RADIANS;
  const deltaLongitude = (to.longitude - from.longitude) * DEGREES_TO_RADIANS;
  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(from.latitude * DEGREES_TO_RADIANS) *
      Math.cos(to.latitude * DEGREES_TO_RADIANS) *
      Math.sin(deltaLongitude / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a))));
}

/** Whole minutes between check-in and check-out (or `now` while still checked in); never negative. */
export function workedMinutes(checkInAt: Date, checkOutAt: Date | null, now: Date): number {
  const end = checkOutAt ?? now;
  return Math.max(0, Math.floor((end.getTime() - checkInAt.getTime()) / MILLISECONDS_PER_MINUTE));
}

/** A day on the calendar or in the team table; `none` = no record yet (today or the future), `untracked` = before
 *  attendance started for this person, shown as a dash and never counted (docs/ATTENDANCE.md). */
export const dayStatusSchema = z.union([attendanceStatusSchema, z.enum(['none', 'untracked'])]);
export type DayStatus = z.infer<typeof dayStatusSchema>;

export const attendanceRecordSchema = z.object({
  status: attendanceStatusSchema,
  checkInAt: z.iso.datetime().nullable(),
  checkOutAt: z.iso.datetime().nullable(),
  minutesLate: z.number().int().min(0),
  /** Checked in on a weekend or holiday: never late, kept for payroll (HRFlow does not calculate pay). */
  workedOnDayOff: z.boolean(),
  /** Checked out before the end of a working day. */
  leftEarly: z.boolean(),
});
export type AttendanceRecord = z.infer<typeof attendanceRecordSchema>;

export const officeZoneSchema = geoPointSchema.extend({
  radiusMeters: z.number().int().positive(),
});
export type OfficeZone = z.infer<typeof officeZoneSchema>;

export const todayAttendanceSchema = z.object({
  date: isoDateSchema,
  /** The server clock; the web clock runs from this offset, not from the device's time. */
  serverTime: z.iso.datetime(),
  timeZone: z.string(),
  workStart: z.string(),
  workEnd: z.string(),
  /** The length of the working day in Company settings. */
  dailyTargetMinutes: z.number().int().positive(),
  /** Why today is not a working day; checking in then needs a confirmation. */
  dayOff: z.enum(['weekend', 'holiday']).nullable(),
  /** null when the office is not placed or its restriction is off: check-in is then not limited by location. */
  office: officeZoneSchema.nullable(),
  record: attendanceRecordSchema.nullable(),
});
export type TodayAttendance = z.infer<typeof todayAttendanceSchema>;

export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
export const monthAttendanceQuerySchema = z.object({ month: monthSchema });

export const monthAttendanceSchema = z.object({
  month: monthSchema,
  today: isoDateSchema,
  days: z.array(
    z.object({ date: isoDateSchema, status: dayStatusSchema, workedOnDayOff: z.boolean() }),
  ),
});
export type MonthAttendance = z.infer<typeof monthAttendanceSchema>;

/** `workedOnDayOff` reads the flag, the others the day's status. */
export const TEAM_STATUS_FILTERS = [
  'present',
  'late',
  'absent',
  'none',
  'leave',
  'weekend',
  'holiday',
  'workedOnDayOff',
] as const;
export type TeamStatusFilter = (typeof TEAM_STATUS_FILTERS)[number];

export const teamAttendanceQuerySchema = z.object({
  date: isoDateSchema.optional(),
  q: z.string().trim().max(ATTENDANCE_SEARCH_MAX_LENGTH).optional(),
  departmentId: departmentFilterSchema,
  status: optionalFilter(z.enum(TEAM_STATUS_FILTERS)),
});
export type TeamAttendanceQuery = z.input<typeof teamAttendanceQuerySchema>;

export const teamAttendanceRowSchema = z.object({
  employee: z.object({
    id: z.uuid(),
    name: bilingualSchema,
    role: z.object({ key: z.string(), name: bilingualSchema }),
    department: z.object({ id: z.uuid(), name: bilingualSchema }).nullable(),
  }),
  status: dayStatusSchema,
  checkInAt: z.iso.datetime().nullable(),
  checkOutAt: z.iso.datetime().nullable(),
  workedMinutes: z.number().int().min(0).nullable(),
  workedOnDayOff: z.boolean(),
  leftEarly: z.boolean(),
});
export type TeamAttendanceRow = z.infer<typeof teamAttendanceRowSchema>;

export const teamAttendanceSchema = z.object({
  date: isoDateSchema,
  /** `team`: the people who report to you; `company`: everyone (needs att.edit). */
  scope: z.enum(['team', 'company']),
  /** The department shown in the locked filter for a team scope. */
  department: z.object({ id: z.uuid(), name: bilingualSchema }).nullable(),
  /** People in the scope before any filter; 0 for somebody nobody reports to. */
  people: z.number().int().min(0),
  items: z.array(teamAttendanceRowSchema),
});
export type TeamAttendance = z.infer<typeof teamAttendanceSchema>;

/** Today's head counts for the dashboard cards, over the same people as the team table. */
export const attendanceSummarySchema = z.object({
  date: isoDateSchema,
  scope: teamAttendanceSchema.shape.scope,
  department: teamAttendanceSchema.shape.department,
  total: z.number().int().min(0),
  counts: z.object({
    present: z.number().int().min(0),
    absent: z.number().int().min(0),
    late: z.number().int().min(0),
    leave: z.number().int().min(0),
  }),
});
export type AttendanceSummary = z.infer<typeof attendanceSummarySchema>;
