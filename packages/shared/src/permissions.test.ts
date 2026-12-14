import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_KEYS,
  groupOfPermission,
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

  it('grants the admin every permission', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.admin).toEqual(PERMISSION_KEYS);
  });

  it('finds the group of a key', () => {
    expect(groupOfPermission('rp.export')).toBe('rp');
  });
});
