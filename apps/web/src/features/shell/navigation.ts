// Navigation built from permission keys, never role names. The design gives three menus (self service, team,
// company administration); the strongest permission a user holds picks the menu, then each item needs its own key.
import type { PermissionKey } from '@hrflow/shared';
import {
  ChartNoAxesColumn,
  Check,
  FileText,
  House,
  LayoutDashboard,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type AppPath =
  | '/home'
  | '/leave/new'
  | '/requests'
  | '/dashboard'
  | '/approvals'
  | '/team'
  | '/reports'
  | '/admin/employees'
  | '/admin/roles'
  | '/admin/settings';

export type ShellLabelKey =
  | 'home'
  | 'newLeave'
  | 'myRequests'
  | 'dashboard'
  | 'approvals'
  | 'teamAttendance'
  | 'reports'
  | 'employees'
  | 'roles'
  | 'settings';

export interface NavItem {
  path: AppPath;
  labelKey: ShellLabelKey;
  icon: LucideIcon;
  permission: PermissionKey;
}

export interface NavGroup {
  labelKey?: 'groupOverview' | 'groupAdministration';
  items: readonly NavItem[];
}

export type Workspace = 'self' | 'team' | 'company';

const ITEMS = {
  home: { path: '/home', labelKey: 'home', icon: House, permission: 'att.self' },
  newLeave: { path: '/leave/new', labelKey: 'newLeave', icon: Plus, permission: 'lv.req' },
  myRequests: { path: '/requests', labelKey: 'myRequests', icon: FileText, permission: 'lv.req' },
  dashboard: {
    path: '/dashboard',
    labelKey: 'dashboard',
    icon: LayoutDashboard,
    permission: 'att.team',
  },
  approvals: { path: '/approvals', labelKey: 'approvals', icon: Check, permission: 'lv.team' },
  teamAttendance: {
    path: '/team',
    labelKey: 'teamAttendance',
    icon: Users,
    permission: 'att.team',
  },
  reports: {
    path: '/reports',
    labelKey: 'reports',
    icon: ChartNoAxesColumn,
    permission: 'rp.view',
  },
  employees: {
    path: '/admin/employees',
    labelKey: 'employees',
    icon: Users,
    permission: 'pp.edit',
  },
  roles: { path: '/admin/roles', labelKey: 'roles', icon: ShieldCheck, permission: 'pp.roles' },
  settings: {
    path: '/admin/settings',
    labelKey: 'settings',
    icon: SlidersHorizontal,
    permission: 'co.set',
  },
} as const satisfies Record<string, NavItem>;

const MENUS: Record<Workspace, readonly NavGroup[]> = {
  self: [{ items: [ITEMS.home, ITEMS.newLeave, ITEMS.myRequests] }],
  team: [
    {
      labelKey: 'groupOverview',
      items: [ITEMS.dashboard, ITEMS.approvals, ITEMS.teamAttendance, ITEMS.reports],
    },
  ],
  company: [
    { labelKey: 'groupOverview', items: [ITEMS.dashboard, ITEMS.reports] },
    { labelKey: 'groupAdministration', items: [ITEMS.employees, ITEMS.roles, ITEMS.settings] },
  ],
};

const COMPANY_ADMIN_KEYS: readonly PermissionKey[] = ['co.set', 'pp.roles', 'pp.edit'];
const TEAM_KEYS: readonly PermissionKey[] = ['att.team', 'lv.team', 'lv.all'];

/** The permission a destination needs: the key of its menu item. */
export function permissionForPath(path: AppPath): PermissionKey {
  const item = Object.values(ITEMS).find((candidate) => candidate.path === path);
  if (!item) throw new Error(`No menu item for ${path}`);
  return item.permission;
}

export function workspaceFor(permissions: readonly PermissionKey[]): Workspace {
  if (COMPANY_ADMIN_KEYS.some((key) => permissions.includes(key))) return 'company';
  if (TEAM_KEYS.some((key) => permissions.includes(key))) return 'team';
  return 'self';
}

export function navigationFor(permissions: readonly PermissionKey[]): NavGroup[] {
  return MENUS[workspaceFor(permissions)]
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => permissions.includes(item.permission)),
    }))
    .filter((group) => group.items.length > 0);
}

/** Where a user lands after sign-in: the first screen of their menu (Home or Dashboard in the design). */
export function homePathFor(permissions: readonly PermissionKey[]): AppPath | undefined {
  return navigationFor(permissions)[0]?.items[0]?.path;
}

/**
 * The phone bottom bar: the first four menu items; self-service users get Alerts as the fourth.
 * Intentional, from the design: HRFlowApp's bottomnav() keeps items.slice(0, 4) (3 + Alerts for employees) and
 * has no "More" item, so a Company Admin's fifth item (Company settings) is not in the bar on phones.
 */
export const BOTTOM_BAR_SLOTS = 4;
