// Company settings contract in two parts with their own permission: working hours and the office (co.set), and
// the leave policies (lv.pol). A part the reader may not manage is null, and only sent parts are changed.
import { z } from 'zod';
import { clockTimeSchema, minutesSinceMidnight } from './attendance-rules.js';
import { geoPointSchema } from './attendance.js';
import { bilingualSchema } from './common-schemas.js';

export const GEOFENCE_RADIUS = { min: 50, max: 400, step: 10 } as const;
export const MAX_GRACE_PERIOD_MINUTES = 60;
export const MAX_YEARLY_ALLOWANCE_DAYS = 60;
export const MAX_ADDRESS_LENGTH = 200;
export const POLICY_LEAVE_TYPES = ['annual', 'sick', 'casual'] as const;

const WEEKDAYS_PER_WEEK = 7;
const weekdaySchema = z
  .number()
  .int()
  .min(0)
  .max(WEEKDAYS_PER_WEEK - 1);
const addressSchema = z.string().trim().max(MAX_ADDRESS_LENGTH);
const allowanceSchema = z.number().int().min(0).max(MAX_YEARLY_ALLOWANCE_DAYS);

const workplaceShape = z.object({
  workingWeekdays: z
    .array(weekdaySchema)
    .min(1)
    .refine((days) => new Set(days).size === days.length),
  workStart: clockTimeSchema,
  workEnd: clockTimeSchema,
  gracePeriodMinutes: z.number().int().min(0).max(MAX_GRACE_PERIOD_MINUTES),
  address: z.object({ ar: addressSchema, en: addressSchema }),
  /** Null until the office is placed; check-in is then not limited by location. */
  office: geoPointSchema.nullable(),
  radiusMeters: z
    .number()
    .int()
    .min(GEOFENCE_RADIUS.min)
    .max(GEOFENCE_RADIUS.max)
    .multipleOf(GEOFENCE_RADIUS.step),
});

export const workplaceSettingsSchema = workplaceShape.refine(
  ({ workStart, workEnd }) => minutesSinceMidnight(workEnd) > minutesSinceMidnight(workStart),
  { path: ['workEnd'] },
);
export type WorkplaceSettings = z.infer<typeof workplaceSettingsSchema>;

export const leavePolicySettingsSchema = z.object({
  allowances: z.object({
    annual: allowanceSchema,
    sick: allowanceSchema,
    casual: allowanceSchema,
  }),
  carryOverEnabled: z.boolean(),
  medicalReportRequired: z.boolean(),
});
export type LeavePolicySettings = z.infer<typeof leavePolicySettingsSchema>;

export const companySettingsSchema = z.object({
  workplace: workplaceShape.nullable(),
  leavePolicy: leavePolicySettingsSchema
    .extend({ carryOverMaxDays: z.number().int().min(0) })
    .nullable(),
});
export type CompanySettings = z.infer<typeof companySettingsSchema>;

export const updateCompanySettingsSchema = z
  .object({
    workplace: workplaceSettingsSchema.optional(),
    leavePolicy: leavePolicySettingsSchema.optional(),
  })
  .refine(({ workplace, leavePolicy }) => workplace !== undefined || leavePolicy !== undefined);
export type UpdateCompanySettings = z.infer<typeof updateCompanySettingsSchema>;

/** A new department, from the inline "Create department" action of an empty department list. */
export const DEPARTMENT_NAME_MAX_LENGTH = 80;
export const departmentInputSchema = z.object({
  nameAr: z.string().trim().min(1).max(DEPARTMENT_NAME_MAX_LENGTH),
  /** Empty takes the Arabic name, as employee names do. */
  nameEn: z.string().trim().max(DEPARTMENT_NAME_MAX_LENGTH),
});
export type DepartmentInput = z.infer<typeof departmentInputSchema>;
export const departmentSchema = z.object({ id: z.uuid(), name: bilingualSchema });
export type DepartmentSummary = z.infer<typeof departmentSchema>;
