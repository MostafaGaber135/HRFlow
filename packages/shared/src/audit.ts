// Contracts of the activity log (/admin/audit, audit.view): who did what to what, and when. An entry names the
// details that changed and never their values. Only the actions listed here are ever served, so a new or internal
// action stays hidden until somebody adds it on purpose.
import { z } from 'zod';
import { bilingualSchema, optionalFilter } from './common-schemas.js';

/** What an entry is about, each with its actions as stored in the audit table. */
export const AUDIT_ACTIONS_BY_ENTITY = {
  employee: [
    'employee.created',
    'employee.updated',
    'employee.sensitive_updated',
    'employee.activated',
    'employee.deactivated',
    'employee.invite_sent',
    'employee.invite_cancelled',
    'employee.reset_requested',
  ],
  account: [
    'account.invite_accepted',
    'account.password_reset',
    'account.password_changed',
    'account.profile_updated',
    'account.email_changed',
    'account.otp_sent',
    'account.otp_failed',
    'account.otp_verified',
    'account.step_up_requested',
    'account.step_up_mismatch',
    'account.step_up_passed',
    'account.sign_in_disowned',
    'session.others_signed_out',
    'session.device_signed_out',
    'session.signed_out',
    'session.reuse_detected',
  ],
  attendance: ['attendance.checked_in', 'attendance.checked_out', 'attendance.reflagged'],
  leave: [
    'leave_request.created',
    'leave_request.submitted',
    'leave_request.approved',
    'leave_request.auto_approved',
    'leave_request.rejected',
    'leave_request.commented',
    'leave_request.comment_deleted',
    'leave_request.edited',
    'leave_request.discarded',
    'leave_request.withdrawn',
    'leave_request.recalculated',
    'leave.balance_adjusted',
  ],
  role: ['role.permissions_updated'],
  company: [
    'company.created',
    'company.workplace_updated',
    'company.leave_policy_updated',
    'company.leave_policy_migrated',
    'company.ownership_transferred',
  ],
  department: ['department.created', 'department.renamed', 'department.deleted'],
  holiday: [
    'holiday.added',
    'holiday.updated',
    'holiday.deleted',
    'holiday.official_added',
    'holiday.imported',
  ],
  payroll: [
    'payroll.salary_changed',
    'payroll.item_changed',
    'payroll.leaving_date_changed',
    'payroll.settings_updated',
    'payroll.run_created',
    'payroll.run_recalculated',
    'payroll.run_reviewed',
    'payroll.run_reopened',
    'payroll.run_approved',
    'payroll.run_deleted',
    'payroll.day_decided',
    'payroll.manual_changed',
    'payroll.adjustment_added',
    'payroll.adjustment_removed',
    'payroll.exported',
  ],
  report: ['report.exported', 'report.monthly_generated'],
} as const;

export type AuditEntity = keyof typeof AUDIT_ACTIONS_BY_ENTITY;
export type AuditAction = (typeof AUDIT_ACTIONS_BY_ENTITY)[AuditEntity][number];

export const AUDIT_ENTITIES = Object.keys(AUDIT_ACTIONS_BY_ENTITY) as AuditEntity[];
export const AUDIT_ACTIONS: readonly AuditAction[] = Object.values(AUDIT_ACTIONS_BY_ENTITY).flat();

/** Kept in the table for investigations and never shown: seeing it would tell an admin that an address has an
 *  account in another company (docs/SECURITY.md). */
export const INTERNAL_AUDIT_ACTIONS = ['employee.address_in_other_company'] as const;

/** Details an entry can name as changed. "sensitive" stands for any sensitive detail, for readers without pp.sens. */
export const AUDIT_FIELDS = [
  'name',
  'email',
  'phone',
  'jobTitle',
  'department',
  'manager',
  'role',
  'status',
  'joinedOn',
  'birthDate',
  'gender',
  'disability',
  'hardship',
  'priorServiceMonths',
  'sensitive',
  'permissions',
  'owner',
  'workingHours',
  'officeLocation',
  'leaveRules',
  'date',
  'kind',
] as const;
export type AuditField = (typeof AUDIT_FIELDS)[number];

const auditEntitySchema = z.enum(AUDIT_ENTITIES);
const auditActionSchema = z.enum(AUDIT_ACTIONS);

/** The actor filter's choice for what the system did by itself. */
export const SYSTEM_ACTOR = 'system';
export const AUDIT_PAGE_SIZE = 25;
const MAX_PAGE = 100_000;

export const auditQuerySchema = z
  .object({
    actor: optionalFilter(z.union([z.uuid(), z.literal(SYSTEM_ACTOR)])),
    entity: optionalFilter(auditEntitySchema),
    action: optionalFilter(auditActionSchema),
    /** Calendar days in the company's time zone, both included. */
    from: optionalFilter(z.iso.date()),
    to: optionalFilter(z.iso.date()),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1),
  })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'] });
export type AuditQuery = z.output<typeof auditQuerySchema>;

const personSchema = z.object({ id: z.uuid(), name: bilingualSchema });

export const auditEntrySchema = z.object({
  id: z.uuid(),
  at: z.iso.datetime(),
  /** Null when the system did it, or when it is not known who did. */
  actor: personSchema.nullable(),
  entity: auditEntitySchema,
  action: auditActionSchema,
  /** Whom or what it is about: a person, a department, a holiday… Null when the action says it all. */
  subject: z.object({ name: bilingualSchema.nullable(), code: z.string().nullable() }).nullable(),
  changed: z.array(z.enum(AUDIT_FIELDS)),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditPageSchema = z.object({
  items: z.array(auditEntrySchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

/** Everyone who can be chosen in the actor filter. */
export const auditActorsSchema = z.array(personSchema);
export type AuditActors = z.infer<typeof auditActorsSchema>;

export function auditEntityOf(action: AuditAction): AuditEntity {
  const found = AUDIT_ENTITIES.find((entity) =>
    (AUDIT_ACTIONS_BY_ENTITY[entity] as readonly string[]).includes(action),
  );
  if (!found) throw new Error(`Action ${action} belongs to no entity`);
  return found;
}
