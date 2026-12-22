// Permission keys from the design's roles matrix and the default grant for each system role.
// The server guards every endpoint with these keys; the web app only uses them to hide UI.
import { z } from 'zod';
import type { RoleKey } from './domain.js';

export const PERMISSION_GROUPS = [
  { group: 'att', keys: ['att.self', 'att.team', 'att.edit'] },
  { group: 'lv', keys: ['lv.req', 'lv.team', 'lv.all', 'lv.pol'] },
  { group: 'pp', keys: ['pp.view', 'pp.edit', 'pp.roles', 'pp.sens'] },
  { group: 'rp', keys: ['rp.view', 'rp.export'] },
  { group: 'co', keys: ['co.set', 'audit.view'] },
] as const;

export type PermissionGroup = (typeof PERMISSION_GROUPS)[number]['group'];

export const PERMISSION_KEYS = [
  'att.self',
  'att.team',
  'att.edit',
  'lv.req',
  'lv.team',
  'lv.all',
  'lv.pol',
  'pp.view',
  'pp.edit',
  'pp.roles',
  /** Sensitive details used by the leave rules: birth date, gender, disability, hardship, earlier service. */
  'pp.sens',
  'rp.view',
  'rp.export',
  'co.set',
  'audit.view',
] as const;

export const permissionKeySchema = z.enum(PERMISSION_KEYS);
export type PermissionKey = z.infer<typeof permissionKeySchema>;

/** Default matrix, copied from the prototype's roles screen. */
export const DEFAULT_ROLE_PERMISSIONS: Record<RoleKey, readonly PermissionKey[]> = {
  employee: ['att.self', 'lv.req'],
  manager: ['att.self', 'att.team', 'lv.req', 'lv.team', 'pp.view', 'rp.view', 'rp.export'],
  admin: PERMISSION_KEYS,
};

export function groupOfPermission(key: PermissionKey): PermissionGroup {
  const found = PERMISSION_GROUPS.find((entry) => (entry.keys as readonly string[]).includes(key));
  if (!found) {
    throw new Error(`Permission ${key} has no group`);
  }
  return found.group;
}
