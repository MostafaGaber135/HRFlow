import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { canManageRole } from './employee-access.js';

const holding = (keys: readonly PermissionKey[]) => new Set(keys);

describe('canManageRole', () => {
  it('lets the Company Admin manage every role', () => {
    for (const role of ['employee', 'manager', 'admin'] as const)
      expect(
        canManageRole(holding(DEFAULT_ROLE_PERMISSIONS.admin), DEFAULT_ROLE_PERMISSIONS[role]),
      ).toBe(true);
  });

  it('never lets pp.edit reach a role with grants the actor lacks', () => {
    const managerWithEdit = holding([...DEFAULT_ROLE_PERMISSIONS.manager, 'pp.edit']);
    expect(canManageRole(managerWithEdit, DEFAULT_ROLE_PERMISSIONS.employee)).toBe(true);
    expect(canManageRole(managerWithEdit, DEFAULT_ROLE_PERMISSIONS.manager)).toBe(true);
    expect(canManageRole(managerWithEdit, DEFAULT_ROLE_PERMISSIONS.admin)).toBe(false);
    expect(canManageRole(holding(['pp.edit']), DEFAULT_ROLE_PERMISSIONS.employee)).toBe(false);
  });
});
