import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import {
  bottomBarFor,
  homePathFor,
  labelForPathname,
  navigationFor,
  permissionsForPath,
} from './navigation';

const labels = (permissions: readonly PermissionKey[]) =>
  navigationFor(permissions).map((group) => [
    group.labelKey ?? null,
    group.items.map((item) => item.labelKey),
  ]);

const SELF = ['home', 'newLeave', 'myRequests', 'myBalances'];
const TEAM = ['dashboard', 'approvals', 'teamAttendance', 'reports'];

describe('navigationFor', () => {
  it('gives an employee the self-service menu without a group label', () => {
    expect(labels(DEFAULT_ROLE_PERMISSIONS.employee)).toEqual([[null, SELF]]);
    expect(homePathFor(DEFAULT_ROLE_PERMISSIONS.employee)).toBe('/home');
  });

  it('gives a manager the team menu, then their own pages', () => {
    expect(labels(DEFAULT_ROLE_PERMISSIONS.manager)).toEqual([
      ['groupOverview', [...TEAM, ...SELF]],
    ]);
    expect(homePathFor(DEFAULT_ROLE_PERMISSIONS.manager)).toBe('/dashboard');
  });

  it('gives a company admin every screen', () => {
    expect(labels(DEFAULT_ROLE_PERMISSIONS.admin)).toEqual([
      ['groupOverview', [...TEAM, ...SELF]],
      ['groupAdministration', ['employees', 'roles', 'settings', 'audit']],
    ]);
    expect(homePathFor(DEFAULT_ROLE_PERMISSIONS.admin)).toBe('/dashboard');
  });

  it.each(['lv.team', 'lv.all'] as const)('shows Approvals to anyone with %s', (key) => {
    expect(labels([key])).toEqual([['groupOverview', ['approvals']]]);
    expect(permissionsForPath('/approvals')).toContain(key);
  });

  it.each(['co.set', 'lv.pol'] as const)('shows Company settings to anyone with %s', (key) => {
    expect(labels([key])).toEqual([['groupAdministration', ['settings']]]);
    expect(permissionsForPath('/admin/settings')).toContain(key);
  });

  it('BUG-F5 shows the activity log to anyone with audit.view', () => {
    expect(labels(['audit.view'])).toEqual([['groupAdministration', ['audit']]]);
    expect(homePathFor(['audit.view'])).toBe('/admin/audit');
  });

  it('shows Request leave to anyone with lv.req, whatever else they hold', () => {
    for (const permissions of [['lv.req'], ['lv.req', 'co.set'], ['lv.req', 'lv.all']] as const)
      expect(labels(permissions).flat(2)).toContain('newLeave');
    const withoutRequests = DEFAULT_ROLE_PERMISSIONS.admin.filter((key) => key !== 'lv.req');
    expect(labels(withoutRequests).flat(2)).not.toContain('newLeave');
  });

  it('builds menus from keys alone', () => {
    expect(labels([...DEFAULT_ROLE_PERMISSIONS.employee, 'co.set'])).toEqual([
      ['groupOverview', SELF],
      ['groupAdministration', ['settings']],
    ]);
    expect(labels(['pp.roles'])).toEqual([['groupAdministration', ['roles']]]);
    expect(labels([])).toEqual([]);
    expect(homePathFor([])).toBeUndefined();
  });
});

describe('bottomBarFor', () => {
  const bar = (permissions: readonly PermissionKey[]) => {
    const { items, more, alertsSlot } = bottomBarFor(permissions);
    const keys = (list: typeof items) => list.map((item) => item.labelKey);
    return { items: keys(items), more: keys(more), alertsSlot };
  };

  it('keeps the design’s bar for employees: three items and Alerts', () => {
    // My balances stays off this bar: Home links to it.
    expect(bar(DEFAULT_ROLE_PERMISSIONS.employee)).toEqual({
      items: ['home', 'newLeave', 'myRequests'],
      more: [],
      alertsSlot: true,
    });
  });

  it('puts what does not fit behind More, so every sidebar page is reachable', () => {
    expect(bar(DEFAULT_ROLE_PERMISSIONS.manager)).toEqual({
      items: ['dashboard', 'approvals', 'teamAttendance'],
      more: ['reports', ...SELF],
      alertsSlot: false,
    });
    const admin = bar(DEFAULT_ROLE_PERMISSIONS.admin);
    expect([...admin.items, ...admin.more]).toEqual(
      navigationFor(DEFAULT_ROLE_PERMISSIONS.admin).flatMap((group) =>
        group.items.map((item) => item.labelKey),
      ),
    );
  });

  it('needs no More while four items are enough', () => {
    expect(bar(['lv.all', 'rp.view', 'pp.roles', 'co.set'])).toEqual({
      items: ['approvals', 'reports', 'roles', 'settings'],
      more: [],
      alertsSlot: false,
    });
  });
});

describe('labelForPathname', () => {
  it('names a screen and the pages under it without looking at the menu', () => {
    expect(labelForPathname('/leave/new')).toBe('newLeave');
    expect(labelForPathname('/approvals/123')).toBe('approvals');
    expect(labelForPathname('/elsewhere')).toBe('home');
  });
});
