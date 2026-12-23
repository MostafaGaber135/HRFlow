// Attendance report contract: the filters, the four headline figures, the daily trend and the late arrivals per
// department. Rates are shares of every scheduled employee-day; what is neither attended nor absent was leave.
import { z } from 'zod';
import { bilingualSchema, departmentFilterSchema } from './common-schemas.js';
import { prorationSchema } from './leave-accounts.js';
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

/** Whom a report covers: everyone, or only the people who report to the viewer. */
const reportScopeSchema = z.enum(['company', 'team']);

export const attendanceReportSchema = z.object({
  scope: reportScopeSchema,
  /** People in the scope before the department filter; 0 for a viewer nobody reports to. */
  people: z.number().int().min(0),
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
  /** Check-ins on a weekend or holiday; in no rate (docs/ATTENDANCE.md). */
  daysOffWorked: z.number().int().min(0),
  /** Finished working days only, oldest first. */
  trend: z.array(z.object({ date: isoDateSchema, rate: percentSchema })),
  /** Most late arrivals first; a null department groups people without one. */
  lateByDepartment: z.array(
    z.object({ department: departmentSchema.nullable(), count: z.number().int().min(0) }),
  ),
  /** One row per department with somebody in the scope and filter, in the company's order; people without one last. */
  departmentSummary: z.array(
    z.object({
      department: departmentSchema.nullable(),
      people: z.number().int().min(1),
      /** Null when nobody there was tracked in the period yet. */
      attendanceRate: percentSchema.nullable(),
      lateArrivals: z.number().int().min(0),
      /** Finished working days spent on approved leave, over all its people. */
      leaveDays: z.number().int().min(0),
    }),
  ),
});
export type AttendanceReport = z.infer<typeof attendanceReportSchema>;
export type DepartmentReportRow = AttendanceReport['departmentSummary'][number];

/** Leave balances report: one row per active employee for the current leave year (rp.view; export needs rp.export). */
export const leaveBalanceReportQuerySchema = z.object({
  departmentId: departmentFilterSchema,
  /** Only the people with unused days older than the settlement window (Art. 125). */
  toSettleOnly: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});
export type LeaveBalanceReportQuery = z.output<typeof leaveBalanceReportQuerySchema>;

export const leaveBalanceReportExportQuerySchema = leaveBalanceReportQuerySchema.extend({
  locale: z.enum(['ar', 'en']),
});
export type LeaveBalanceReportExportQuery = z.output<typeof leaveBalanceReportExportQuerySchema>;

const dayCount = z.number().int();

export const leaveBalanceReportRowSchema = z.object({
  employee: z.object({ id: z.uuid(), name: bilingualSchema }),
  department: departmentSchema.nullable(),
  joinedOn: isoDateSchema,
  /** This leave year's annual entitlement. */
  entitlementDays: dayCount,
  /** How a first year's days were worked out; null when they were not prorated. */
  proration: prorationSchema.nullable(),
  /** The first day annual leave can be taken (Art. 124); null once it has come. */
  annualStartsOn: isoDateSchema.nullable(),
  /** Annual and casual days approved or pending this leave year. */
  usedDays: dayCount,
  /** What can still be taken, earlier years within the window included; below zero when more was taken. */
  availableDays: dayCount,
  /** Unused days older than the settlement window, to be settled (Art. 125). */
  toSettleDays: dayCount,
});
export type LeaveBalanceReportRow = z.infer<typeof leaveBalanceReportRowSchema>;

export const leaveBalanceReportSchema = z.object({
  scope: reportScopeSchema,
  year: z.number().int(),
  settleWithinYears: z.number().int(),
  departments: z.array(departmentSchema),
  rows: z.array(leaveBalanceReportRowSchema),
  totals: z.object({
    people: z.number().int().min(0),
    availableDays: dayCount,
    toSettleDays: dayCount,
    toSettlePeople: z.number().int().min(0),
  }),
});
export type LeaveBalanceReport = z.infer<typeof leaveBalanceReportSchema>;
