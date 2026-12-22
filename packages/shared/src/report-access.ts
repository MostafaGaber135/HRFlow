// Which permissions each report needs, in one place: the API guards its routes with it and the web app shows only
// the sections it allows, so nobody sees a section that would answer 403. The matrix is in docs/ROLES.md.
import type { PermissionKey } from './permissions.js';

export const REPORT_SECTIONS = [
  'attendance',
  'attendanceExport',
  'leaveBalances',
  'leaveBalancesExport',
] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];

export interface ReportAccess {
  /** Every one of these. */
  all: readonly [PermissionKey, ...PermissionKey[]];
  /** And at least one of these. */
  any?: readonly [PermissionKey, ...PermissionKey[]];
}

/** The leave balances name people: the whole company with lv.all or lv.pol, direct reports with lv.team. */
const LEAVE_READERS = ['lv.all', 'lv.pol', 'lv.team'] as const;

export const REPORT_ACCESS: Record<ReportSection, ReportAccess> = {
  attendance: { all: ['rp.view'] },
  attendanceExport: { all: ['rp.view', 'rp.export'] },
  leaveBalances: { all: ['rp.view'], any: LEAVE_READERS },
  leaveBalancesExport: { all: ['rp.view', 'rp.export'], any: LEAVE_READERS },
};

export function canOpenReport(
  permissions: Iterable<PermissionKey> | undefined,
  section: ReportSection,
): boolean {
  const held = new Set(permissions);
  const { all, any } = REPORT_ACCESS[section];
  return all.every((key) => held.has(key)) && (any?.some((key) => held.has(key)) ?? true);
}
