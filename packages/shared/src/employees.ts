// Contracts for the employees screen: the list query and row, the add/edit form, and the filter options.
// The same Zod schemas validate the drawer in the browser and the request body on the server.
import { z } from 'zod';
import { emailSchema } from './auth.js';
import { employeeStatusSchema, roleKeySchema } from './domain.js';
import { isoDateSchema } from './working-days.js';

export const EMPLOYEE_NAME_MAX_LENGTH = 100;
export const EMPLOYEE_SEARCH_MAX_LENGTH = 100;
export const PHONE_MAX_LENGTH = 32;
/** The list returns at most this many rows per request; the design shows one page. */
export const EMPLOYEE_PAGE_SIZE = 200;
/** Digits with an optional leading +, spaces and dashes, as the design's "+20 100 000 0000". */
const PHONE_PATTERN = /^\+?[0-9][0-9 -]{5,}$/;

const bilingualSchema = z.object({ ar: z.string(), en: z.string() });

const optionalFilter = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess((value) => (value === '' || value === 'all' ? undefined : value), schema.optional());

export const employeeListQuerySchema = z.object({
  q: z.string().trim().max(EMPLOYEE_SEARCH_MAX_LENGTH).optional(),
  departmentId: optionalFilter(z.uuid()),
  role: optionalFilter(roleKeySchema),
  status: optionalFilter(employeeStatusSchema),
});
export type EmployeeListQuery = z.output<typeof employeeListQuerySchema>;

export const employeeRowSchema = z.object({
  id: z.uuid(),
  name: bilingualSchema,
  email: z.string(),
  phone: z.string().nullable(),
  department: z.object({ id: z.uuid(), name: bilingualSchema }).nullable(),
  role: z.object({ id: z.uuid(), key: roleKeySchema, name: bilingualSchema }),
  status: employeeStatusSchema,
  joinedOn: isoDateSchema,
});
export type EmployeeRow = z.infer<typeof employeeRowSchema>;

export const employeeListSchema = z.object({
  items: z.array(employeeRowSchema),
  /** Rows matching the filters. */
  total: z.number().int().nonnegative(),
  /** All employees in the company, for the "N of M" footer. */
  companyTotal: z.number().int().nonnegative(),
});
export type EmployeeList = z.infer<typeof employeeListSchema>;

export const employeeFormOptionsSchema = z.object({
  departments: z.array(z.object({ id: z.uuid(), name: bilingualSchema })),
  roles: z.array(z.object({ id: z.uuid(), key: roleKeySchema, name: bilingualSchema })),
});
export type EmployeeFormOptions = z.infer<typeof employeeFormOptionsSchema>;

/** The drawer's fields. An empty English name falls back to the Arabic one, as in the prototype. */
export const employeeInputSchema = z.object({
  nameAr: z.string().trim().min(1).max(EMPLOYEE_NAME_MAX_LENGTH),
  nameEn: z.string().trim().max(EMPLOYEE_NAME_MAX_LENGTH),
  email: emailSchema,
  phone: z.union([z.literal(''), z.string().trim().max(PHONE_MAX_LENGTH).regex(PHONE_PATTERN)]),
  departmentId: z.uuid(),
  roleId: z.uuid(),
  joinedOn: isoDateSchema,
  active: z.boolean(),
});
export type EmployeeInput = z.infer<typeof employeeInputSchema>;

export const employeeIdSchema = z.uuid();
