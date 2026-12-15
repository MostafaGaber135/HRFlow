import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { bottomBarFor, homePathFor, labelForPathname, navigationFor } from './navigation';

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

  it('never drops an allowed item: an employee given att.team keeps self service and gains team items', () => {
    expect(labels([...DEFAULT_ROLE_PERMISSIONS.employee, 'att.team'])).toEqual([
      ['groupOverview', ['home', 'newLeave', 'myRequests', 'dashboard', 'teamAttendance']],
    ]);
    expect(homePathFor([...DEFAULT_ROLE_PERMISSIONS.employee, 'att.team'])).toBe('/home');
  });

  it('adds a single extra grant to the role’s own menu, in the fixed order', () => {
    expect(labels([...DEFAULT_ROLE_PERMISSIONS.employee, 'rp.view'])).toEqual([
      ['groupOverview', ['home', 'newLeave', 'myRequests', 'reports']],
    ]);
    expect(labels([...DEFAULT_ROLE_PERMISSIONS.manager, 'pp.edit'])).toEqual([
      ['groupOverview', ['dashboard', 'approvals', 'teamAttendance', 'reports']],
      ['groupAdministration', ['employees']],
    ]);
    expect(labels([...DEFAULT_ROLE_PERMISSIONS.employee, 'co.set'])).toEqual([
      ['groupOverview', ['home', 'newLeave', 'myRequests']],
      ['groupAdministration', ['settings']],
    ]);
  });

  it('shows everything allowed once a user holds less than a default role', () => {
    const managerWithoutReports = DEFAULT_ROLE_PERMISSIONS.manager.filter(
      (key) => key !== 'rp.view',
    );
    expect(labels(managerWithoutReports)).toEqual([
      [
        'groupOverview',
        ['home', 'newLeave', 'myRequests', 'dashboard', 'approvals', 'teamAttendance'],
      ],
    ]);
    const adminWithoutSettings = DEFAULT_ROLE_PERMISSIONS.admin.filter((key) => key !== 'co.set');
    expect(labels(adminWithoutSettings)).toEqual([
      ['groupOverview', ['dashboard', 'approvals', 'teamAttendance', 'reports']],
      ['groupAdministration', ['employees', 'roles']],
    ]);
  });

  it('builds menus from keys alone, with no self-service items', () => {
    expect(labels(['pp.roles'])).toEqual([['groupAdministration', ['roles']]]);
    expect(labels(['lv.team'])).toEqual([['groupOverview', ['approvals']]]);
    expect(labels([])).toEqual([]);
    expect(homePathFor([])).toBeUndefined();
  });
});

describe('bottomBarFor', () => {
  const paths = (permissions: readonly PermissionKey[]) => {
    const bar = bottomBarFor(permissions);
    return [bar.items.map((item) => item.labelKey), bar.alertsSlot];
  };

  it('keeps the design’s bars for the default roles', () => {
    expect(paths(DEFAULT_ROLE_PERMISSIONS.employee)).toEqual([
      ['home', 'newLeave', 'myRequests'],
      true,
    ]);
    expect(paths(DEFAULT_ROLE_PERMISSIONS.manager)).toEqual([
      ['dashboard', 'approvals', 'teamAttendance', 'reports'],
      false,
    ]);
    expect(paths(DEFAULT_ROLE_PERMISSIONS.admin)).toEqual([
      ['dashboard', 'reports', 'employees', 'roles'],
      false,
    ]);
  });

  it('follows the same union and order as the sidebar for custom grants', () => {
    expect(paths([...DEFAULT_ROLE_PERMISSIONS.employee, 'att.team'])).toEqual([
      ['home', 'newLeave', 'myRequests', 'dashboard'],
      false,
    ]);
    expect(paths(['pp.roles', 'co.set'])).toEqual([['roles', 'settings'], false]);
  });
});

describe('labelForPathname', () => {
  it('names a screen and the pages under it without looking at the menu', () => {
    expect(labelForPathname('/leave/new')).toBe('newLeave');
    expect(labelForPathname('/approvals/123')).toBe('approvals');
    expect(labelForPathname('/elsewhere')).toBe('home');
  });
});
