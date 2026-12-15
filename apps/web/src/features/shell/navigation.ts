// Navigation built from permission keys: every item whose key the user holds, in one fixed order (Overview, then
// Administration). The design's three role menus come out unchanged because of one rule, see hiddenItemsFor().
import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey, type RoleKey } from '@hrflow/shared';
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

/** The design's menu for each default role (HRFlowApp `NAV`). */
const DESIGN_MENUS: Record<RoleKey, readonly NavItem[]> = {
  employee: [ITEMS.home, ITEMS.newLeave, ITEMS.myRequests],
  manager: [ITEMS.dashboard, ITEMS.approvals, ITEMS.teamAttendance, ITEMS.reports],
  admin: [ITEMS.dashboard, ITEMS.reports, ITEMS.employees, ITEMS.roles, ITEMS.settings],
};

/** Every item in display order; self-service and team items form Overview, the rest Administration. */
const OVERVIEW_ITEMS: readonly NavItem[] = [
  ITEMS.home,
  ITEMS.newLeave,
  ITEMS.myRequests,
  ITEMS.dashboard,
  ITEMS.approvals,
  ITEMS.teamAttendance,
  ITEMS.reports,
];
const ADMINISTRATION_ITEMS: readonly NavItem[] = [ITEMS.employees, ITEMS.roles, ITEMS.settings];
const SELF_SERVICE_ITEMS: readonly NavItem[] = DESIGN_MENUS.employee;

/** Most senior first: the first default role whose grants a user holds in full is the one they "are at least". */
const SENIORITY: readonly RoleKey[] = ['admin', 'manager', 'employee'];

/**
 * Items the design leaves out on purpose: the most senior default role whose grants the user holds in full has
 * their permission yet its design menu omits them (a Manager's menu has no Home, an Admin's no Approvals). Someone who holds
 * less than a default Manager (an Employee given att.team, say) loses nothing they are allowed to use.
 */
function hiddenItemsFor(permissions: readonly PermissionKey[]): readonly NavItem[] {
  const role = SENIORITY.find((key) =>
    DEFAULT_ROLE_PERMISSIONS[key].every((permission) => permissions.includes(permission)),
  );
  if (!role) return [];
  const menu = DESIGN_MENUS[role];
  const grants = DEFAULT_ROLE_PERMISSIONS[role];
  return [...OVERVIEW_ITEMS, ...ADMINISTRATION_ITEMS].filter(
    (item) => grants.includes(item.permission) && !menu.includes(item),
  );
}

export function navigationFor(permissions: readonly PermissionKey[]): NavGroup[] {
  const hidden = hiddenItemsFor(permissions);
  const visible = (items: readonly NavItem[]) =>
    items.filter((item) => permissions.includes(item.permission) && !hidden.includes(item));
  const overview = visible(OVERVIEW_ITEMS);
  const administration = visible(ADMINISTRATION_ITEMS);
  // A self-service-only menu has no group label, as in the design's employee sidebar.
  const selfOnly =
    administration.length === 0 && overview.every((item) => SELF_SERVICE_ITEMS.includes(item));
  const groups: NavGroup[] = [
    selfOnly ? { items: overview } : { labelKey: 'groupOverview', items: overview },
    { labelKey: 'groupAdministration', items: administration },
  ];
  return groups.filter((group) => group.items.length > 0);
}

/** True when the menu holds only self-service items: the phone bar then gives its fourth slot to Alerts. */
function isSelfServiceMenu(groups: readonly NavGroup[]): boolean {
  return groups.every((group) => group.items.every((item) => SELF_SERVICE_ITEMS.includes(item)));
}

/** The permission a destination needs: the key of its menu item. */
export function permissionForPath(path: AppPath): PermissionKey {
  const item = Object.values(ITEMS).find((candidate) => candidate.path === path);
  if (!item) throw new Error(`No menu item for ${path}`);
  return item.permission;
}

/** The screen's name for the top bar, also when the user's menu leaves the screen out; Home when unknown. */
export function labelForPathname(pathname: string): ShellLabelKey {
  const item = Object.values(ITEMS).find((candidate) => pathname.startsWith(candidate.path));
  return item?.labelKey ?? 'home';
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

/**
 * The phone bar's items: the sidebar's items in the same order (same union rule), capped to the design's slots.
 * Capped as in the design (no More item); items past the cap stay in the sidebar on wider screens.
 */
export function bottomBarFor(permissions: readonly PermissionKey[]): {
  items: NavItem[];
  alertsSlot: boolean;
} {
  const groups = navigationFor(permissions);
  const alertsSlot = isSelfServiceMenu(groups);
  const items = groups
    .flatMap((group) => group.items)
    .slice(0, alertsSlot ? BOTTOM_BAR_SLOTS - 1 : BOTTOM_BAR_SLOTS);
  return { items, alertsSlot };
}
