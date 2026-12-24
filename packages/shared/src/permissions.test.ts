import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_KEYS,
  effectivePermissions,
  groupOfPermission,
  type PermissionKey,
} from './permissions.js';

describe('permission catalogue', () => {
  it('lists every key exactly once across groups', () => {
    const grouped = PERMISSION_GROUPS.flatMap((entry) => entry.keys);
    expect([...grouped].sort()).toEqual([...PERMISSION_KEYS].sort());
  });

  it('gives employees only self-service permissions', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.employee).toEqual(['att.self', 'lv.req']);
  });

  it('keeps people editing, policies and settings away from managers', () => {
    const forbidden = ['att.edit', 'lv.all', 'lv.pol', 'pp.edit', 'pp.roles', 'co.set'];
    for (const key of forbidden) {
      expect(DEFAULT_ROLE_PERMISSIONS.manager).not.toContain(key);
    }
  });

  it('grants the admin every permission but payroll', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.admin).toEqual(
      PERMISSION_KEYS.filter((key) => !key.startsWith('payroll.')),
    );
  });

  it('gives payroll to the owner, to admins only when granted, and to nobody else', () => {
    const held = (roleKey: string, isOwner: boolean, granted: PermissionKey[] = []) =>
      [...effectivePermissions(granted, { roleKey, isOwner })].sort();
    expect(held('admin', true)).toEqual(['payroll.manage', 'payroll.view']);
    expect(held('admin', false)).toEqual([]);
    expect(held('admin', false, ['payroll.view'])).toEqual(['payroll.view']);
    expect(held('admin', false, ['payroll.manage'])).toEqual(['payroll.manage', 'payroll.view']);
    for (const role of ['employee', 'manager'])
      expect(held(role, false, ['payroll.view', 'payroll.manage', 'lv.req'])).toEqual(['lv.req']);
  });

  it('finds the group of a key', () => {
    expect(groupOfPermission('rp.export')).toBe('rp');
  });
});
