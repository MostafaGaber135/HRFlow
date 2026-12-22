// Navigation built from permission keys alone, never from the role: every screen the user may open is in the menu,
// in one fixed order (Overview: team items, then self service; Administration).
import type { PermissionKey } from '@hrflow/shared';
import {
  CalendarCheck,
  ChartNoAxesColumn,
  Check,
  FileText,
  House,
  LayoutDashboard,
  Plus,
  ScrollText,
  ShieldCheck,
  SlidersVertical,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { canAny } from '@/features/authorization/can';

export type AppPath =
  | '/home'
  | '/leave/new'
  | '/requests'
  | '/leave/balances'
  | '/dashboard'
  | '/approvals'
  | '/team'
  | '/reports'
  | '/admin/employees'
  | '/admin/roles'
  | '/admin/settings'
  | '/admin/audit';

export type ShellLabelKey =
  | 'home'
  | 'newLeave'
  | 'myRequests'
  | 'myBalances'
  | 'dashboard'
  | 'approvals'
  | 'teamAttendance'
  | 'reports'
  | 'employees'
  | 'roles'
  | 'settings'
  | 'audit';

export interface NavItem {
  path: AppPath;
  labelKey: ShellLabelKey;
  icon: LucideIcon;
  /** Holding any one of these shows the item and opens its page. */
  permissions: readonly PermissionKey[];
  /** Left off a self-service phone bar, which has no room for More; Home links to the page instead. */
  homeLinked?: true;
}

export interface NavGroup {
  labelKey?: 'groupOverview' | 'groupAdministration';
  items: readonly NavItem[];
}

const ITEMS = {
  home: { path: '/home', labelKey: 'home', icon: House, permissions: ['att.self'] },
  newLeave: { path: '/leave/new', labelKey: 'newLeave', icon: Plus, permissions: ['lv.req'] },
  myRequests: {
    path: '/requests',
    labelKey: 'myRequests',
    icon: FileText,
    permissions: ['lv.req'],
  },
  myBalances: {
    path: '/leave/balances',
    labelKey: 'myBalances',
    icon: CalendarCheck,
    permissions: ['lv.req'],
    homeLinked: true,
  },
  dashboard: {
    path: '/dashboard',
    labelKey: 'dashboard',
    icon: LayoutDashboard,
    permissions: ['att.team'],
  },
  approvals: {
    path: '/approvals',
    labelKey: 'approvals',
    icon: Check,
    permissions: ['lv.team', 'lv.all'],
  },
  teamAttendance: {
    path: '/team',
    labelKey: 'teamAttendance',
    icon: Users,
    permissions: ['att.team'],
  },
  reports: {
    path: '/reports',
    labelKey: 'reports',
    icon: ChartNoAxesColumn,
    permissions: ['rp.view'],
  },
  employees: {
    path: '/admin/employees',
    labelKey: 'employees',
    icon: Users,
    permissions: ['pp.edit'],
  },
  roles: { path: '/admin/roles', labelKey: 'roles', icon: ShieldCheck, permissions: ['pp.roles'] },
  settings: {
    path: '/admin/settings',
    labelKey: 'settings',
    icon: SlidersVertical,
    permissions: ['co.set', 'lv.pol'],
  },
  audit: {
    path: '/admin/audit',
    labelKey: 'audit',
    icon: ScrollText,
    permissions: ['audit.view'],
  },
} as const satisfies Record<string, NavItem>;

const SELF_SERVICE_ITEMS: readonly NavItem[] = [
  ITEMS.home,
  ITEMS.newLeave,
  ITEMS.myRequests,
  ITEMS.myBalances,
];
/** Team items first, so reviewers keep the design's menu and land on the Dashboard; their own pages follow. */
const OVERVIEW_ITEMS: readonly NavItem[] = [
  ITEMS.dashboard,
  ITEMS.approvals,
  ITEMS.teamAttendance,
  ITEMS.reports,
  ...SELF_SERVICE_ITEMS,
];
const ADMINISTRATION_ITEMS: readonly NavItem[] = [
  ITEMS.employees,
  ITEMS.roles,
  ITEMS.settings,
  ITEMS.audit,
];

export function navigationFor(permissions: readonly PermissionKey[]): NavGroup[] {
  const visible = (items: readonly NavItem[]) =>
    items.filter((item) => canAny(permissions, item.permissions));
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

/** The permissions that open a destination (any one is enough): those of its menu item. */
export function permissionsForPath(path: AppPath): readonly PermissionKey[] {
  const item = Object.values(ITEMS).find((candidate) => candidate.path === path);
  if (!item) throw new Error(`No menu item for ${path}`);
  return item.permissions;
}

/** Everyone has a profile; it opens from the avatar, not from the menu. */
export const PROFILE_PATH = '/profile';

/** A leave request opened from one of the two lists. */
export const REQUEST_DETAIL_PATH = /^\/(requests|approvals)\/./;

export function knownLabelFor(pathname: string): ShellLabelKey | undefined {
  return Object.values(ITEMS).find((candidate) => pathname.startsWith(candidate.path))?.labelKey;
}

/** The screen's name for the top bar; Home when unknown. */
export function labelForPathname(pathname: string): ShellLabelKey {
  return knownLabelFor(pathname) ?? 'home';
}

/** Where a user lands after sign-in: the first screen of their menu (Home or Dashboard in the design). */
export function homePathFor(permissions: readonly PermissionKey[]): AppPath | undefined {
  return navigationFor(permissions)[0]?.items[0]?.path;
}

/** The phone bottom bar has four slots, as in the design. */
export const BOTTOM_BAR_SLOTS = 4;

export interface BottomBarLayout {
  /** Items with a slot of their own. */
  items: readonly NavItem[];
  /** The rest, behind a "More" slot: the same pages as the sidebar stay reachable on phones. */
  more: readonly NavItem[];
  /** Self-service users, whose menu has three items, get Alerts in the fourth slot. */
  alertsSlot: boolean;
}

/** The sidebar's items in the same order; "More" takes the last slot only when they do not all fit. A self-service
 *  bar keeps the design's three items and Alerts: pages Home links to stay off it. */
export function bottomBarFor(permissions: readonly PermissionKey[]): BottomBarLayout {
  const groups = navigationFor(permissions);
  const alertsSlot = isSelfServiceMenu(groups);
  const items = groups
    .flatMap((group) => group.items)
    .filter((item) => !(alertsSlot && item.homeLinked));
  const free = alertsSlot ? BOTTOM_BAR_SLOTS - 1 : BOTTOM_BAR_SLOTS;
  if (items.length <= free) return { items, more: [], alertsSlot };
  return { items: items.slice(0, free - 1), more: items.slice(free - 1), alertsSlot };
}
