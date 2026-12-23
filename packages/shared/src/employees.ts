// Contracts for the employees screen: the list query and row, the add/edit form, and the filter options.
// The same Zod schemas validate the drawer in the browser and the request body on the server.
import { z } from 'zod';
import { bilingualSchema, departmentFilterSchema, optionalFilter } from './common-schemas.js';
import { emailSchema } from './auth.js';
import { employeeStatusSchema, roleKeySchema } from './domain.js';
import { localeSchema } from './locale.js';
import { phoneSchema } from './phone.js';
import { isoDateSchema } from './working-days.js';

export const EMPLOYEE_NAME_MAX_LENGTH = 100;
export const JOB_TITLE_MAX_LENGTH = 100;
export const EMPLOYEE_SEARCH_MAX_LENGTH = 100;
/** The list returns at most this many rows per request; the design shows one page. */
export const EMPLOYEE_PAGE_SIZE = 200;

export const employeeListQuerySchema = z.object({
  q: z.string().trim().max(EMPLOYEE_SEARCH_MAX_LENGTH).optional(),
  departmentId: departmentFilterSchema,
  role: optionalFilter(roleKeySchema),
  status: optionalFilter(employeeStatusSchema),
});
export type EmployeeListQuery = z.output<typeof employeeListQuerySchema>;

export const employeeRowSchema = z.object({
  id: z.uuid(),
  name: bilingualSchema,
  /** The address and the number are null for viewers without pp.edit. */
  email: z.string().nullable(),
  phone: z.string().nullable(),
  /** "EMP-0007", for looking a person up; null for viewers without pp.edit, like the address. */
  employeeNumber: z.string().nullable(),
  /** Their line manager, who approves their leave and sees their attendance. */
  manager: z.object({ id: z.uuid(), name: bilingualSchema }).nullable(),
  department: z.object({ id: z.uuid(), name: bilingualSchema }).nullable(),
  role: z.object({ id: z.uuid(), key: roleKeySchema, name: bilingualSchema }),
  status: employeeStatusSchema,
  /** Created the company, or received it from who did; other admins cannot change their role, status or address. */
  isOwner: z.boolean(),
  /** For invited people: when their invite link stops working (null for invites sent before links expired). */
  inviteExpiresAt: z.iso.datetime().nullable(),
  joinedOn: isoDateSchema,
  jobTitle: z.string().nullable(),
});
export type EmployeeRow = z.infer<typeof employeeRowSchema>;

export const employeeListSchema = z.object({
  items: z.array(employeeRowSchema),
  /** Rows matching the filters. */
  total: z.number().int().nonnegative(),
  /** Everyone the viewer may see (the company, or their direct reports), for the "N of M" footer. */
  companyTotal: z.number().int().nonnegative(),
  /** The person asking is the owner, so "Transfer ownership" is offered. */
  viewerIsOwner: z.boolean(),
});
export type EmployeeList = z.infer<typeof employeeListSchema>;

export const employeeFormOptionsSchema = z.object({
  departments: z.array(z.object({ id: z.uuid(), name: bilingualSchema })),
  roles: z.array(z.object({ id: z.uuid(), key: roleKeySchema, name: bilingualSchema })),
  /** Who can be a line manager: the active people. Empty for viewers without pp.edit. */
  managers: z.array(z.object({ id: z.uuid(), name: bilingualSchema })),
});
export type EmployeeFormOptions = z.infer<typeof employeeFormOptionsSchema>;

/** The drawer's fields. An empty English name falls back to the Arabic one, as in the prototype. */
export const employeeInputSchema = z.object({
  nameAr: z.string().trim().min(1).max(EMPLOYEE_NAME_MAX_LENGTH),
  nameEn: z.string().trim().max(EMPLOYEE_NAME_MAX_LENGTH),
  email: emailSchema,
  phone: phoneSchema,
  jobTitle: z.string().trim().max(JOB_TITLE_MAX_LENGTH).optional(),
  /** Null: no department. A company may have none, and a person may belong to none. */
  departmentId: z.uuid().nullable(),
  roleId: z.uuid(),
  /** Null: no line manager. Left out: unchanged. */
  managerId: z.uuid().nullable().optional(),
  joinedOn: isoDateSchema,
  active: z.boolean(),
  /** Language of the invite, and then of the new person's account. Only read when somebody is added. */
  locale: localeSchema.optional(),
});
export type EmployeeInput = z.infer<typeof employeeInputSchema>;

export const employeeIdSchema = z.uuid();

const EMPLOYEE_NUMBER_DIGITS = 4;

/** 7 → "EMP-0007"; past 9999 the number simply grows ("EMP-12345"). */
export function formatEmployeeNumber(number: number): string {
  return `EMP-${String(number).padStart(EMPLOYEE_NUMBER_DIGITS, '0')}`;
}
