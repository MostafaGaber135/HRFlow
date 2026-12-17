// Attendance report contract: the filters, the four headline figures, the daily trend and the late arrivals per
// department. Rates are shares of every scheduled employee-day; what is neither attended nor absent was leave.
import { z } from 'zod';
import { bilingualSchema, departmentFilterSchema } from './common-schemas.js';
import { isoDateSchema } from './working-days.js';

export const REPORT_RANGE_DAYS = ['7', '30', '90'] as const;
export const DEFAULT_REPORT_RANGE = '30';
export const REPORT_FORMATS = ['pdf', 'xlsx'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const reportQuerySchema = z.object({
  range: z.enum(REPORT_RANGE_DAYS).default(DEFAULT_REPORT_RANGE),
  departmentId: departmentFilterSchema,
});
export type ReportQuery = z.output<typeof reportQuerySchema>;

export const reportExportQuerySchema = reportQuerySchema.extend({
  format: z.enum(REPORT_FORMATS),
  locale: z.enum(['ar', 'en']),
});
export type ReportExportQuery = z.output<typeof reportExportQuerySchema>;

const departmentSchema = z.object({ id: z.uuid(), name: bilingualSchema });
const percentSchema = z.number().min(0).max(100);

export const attendanceReportSchema = z.object({
  from: isoDateSchema,
  to: isoDateSchema,
  /** Every department of the company, for the filter. */
  departments: z.array(departmentSchema),
  /** The filtered department; null for the whole company or for the people without a department. */
  department: departmentSchema.nullable(),
  /** Filtered to the people without a department. */
  withoutDepartment: z.boolean().default(false),
  /** Null when nobody was scheduled to work in the period. */
  attendanceRate: percentSchema.nullable(),
  absenceRate: percentSchema.nullable(),
  lateArrivals: z.number().int().min(0),
  /** Null when nobody has both checked in and out yet. */
  averageDailyHours: z.number().min(0).nullable(),
  /** Finished working days only, oldest first. */
  trend: z.array(z.object({ date: isoDateSchema, rate: percentSchema })),
  /** Most late arrivals first; a null department groups people without one. */
  lateByDepartment: z.array(
    z.object({ department: departmentSchema.nullable(), count: z.number().int().min(0) }),
  ),
});
export type AttendanceReport = z.infer<typeof attendanceReportSchema>;
