import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { homePathFor, navigationFor, workspaceFor } from './navigation';

const labels = (permissions: readonly PermissionKey[]) =>
  navigationFor(permissions).map((group) => [
    group.labelKey ?? null,
    group.items.map((item) => item.labelKey),
  ]);

describe('navigationFor', () => {
  it('gives the default employee the design’s self-service menu', () => {
    expect(labels(DEFAULT_ROLE_PERMISSIONS.employee)).toEqual([
      [null, ['home', 'newLeave', 'myRequests']],
    ]);
    expect(homePathFor(DEFAULT_ROLE_PERMISSIONS.employee)).toBe('/home');
  });

  it('gives the default manager the design’s team menu', () => {
    expect(labels(DEFAULT_ROLE_PERMISSIONS.manager)).toEqual([
      ['groupOverview', ['dashboard', 'approvals', 'teamAttendance', 'reports']],
    ]);
    expect(homePathFor(DEFAULT_ROLE_PERMISSIONS.manager)).toBe('/dashboard');
  });

  it('gives the default company admin the design’s overview and administration menu', () => {
    expect(labels(DEFAULT_ROLE_PERMISSIONS.admin)).toEqual([
      ['groupOverview', ['dashboard', 'reports']],
      ['groupAdministration', ['employees', 'roles', 'settings']],
    ]);
  });

  it('follows permissions, not role names: removing a key removes its item', () => {
    const managerWithoutReports = DEFAULT_ROLE_PERMISSIONS.manager.filter(
      (key) => key !== 'rp.view',
    );
    expect(labels(managerWithoutReports)).toEqual([
      ['groupOverview', ['dashboard', 'approvals', 'teamAttendance']],
    ]);
  });

  it('picks the menu from the strongest permission held', () => {
    expect(workspaceFor(['att.self', 'lv.req', 'co.set'])).toBe('company');
    expect(workspaceFor(['att.self', 'lv.team'])).toBe('team');
    expect(workspaceFor([])).toBe('self');
    expect(homePathFor([])).toBeUndefined();
  });
});
