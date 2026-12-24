// Contracts for the roles & permissions matrix: GET /api/roles and PUT /api/roles/permissions.
// The Company Admin role is locked (full access, never editable), so a company can never lose its last admin.
import { z } from 'zod';
import { roleKeySchema, type RoleKey } from './domain.js';
import { PERMISSION_KEYS, permissionKeySchema } from './permissions.js';

/** The role whose grants can't be changed, as the design states under the matrix. */
export const LOCKED_ROLE_KEY: RoleKey = 'admin';
/** Column order of the matrix (the design's order). */
export const ROLE_DISPLAY_ORDER: readonly RoleKey[] = ['employee', 'manager', 'admin'];
/** Upper bound on roles in one save; a company has the three system roles today. */
export const MAX_ROLES_PER_SAVE = 20;

const bilingualNameSchema = z.object({ ar: z.string(), en: z.string() });

export const roleSummarySchema = z.object({
  id: z.uuid(),
  key: roleKeySchema,
  name: bilingualNameSchema,
  locked: z.boolean(),
  /** The reader may open payroll to this role: the owner, for Company Admins only. */
  payrollEditable: z.boolean(),
  permissions: z.array(permissionKeySchema),
});
export type RoleSummary = z.infer<typeof roleSummarySchema>;

export const roleListSchema = z.array(roleSummarySchema);

const roleGrantsSchema = z.object({
  roleId: z.uuid(),
  permissions: z
    .array(permissionKeySchema)
    .max(PERMISSION_KEYS.length)
    .transform((keys) => [...new Set(keys)]),
});

export const updateRolePermissionsSchema = z.object({
  roles: z
    .array(roleGrantsSchema)
    .min(1)
    .max(MAX_ROLES_PER_SAVE)
    .refine((roles) => new Set(roles.map((role) => role.roleId)).size === roles.length, {
      error: 'duplicate_role',
    }),
});
export type UpdateRolePermissionsInput = z.input<typeof updateRolePermissionsSchema>;
export type UpdateRolePermissions = z.output<typeof updateRolePermissionsSchema>;
