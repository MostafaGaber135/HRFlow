// Whose data a person sees, in one place for every API: the whole company with one of the area's company
// permissions, otherwise only the people who report to them directly (never themselves). docs/ROLES.md has the table.
import type { PermissionKey } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';

export type PeopleArea = 'attendance' | 'leaveBalances' | 'leaveRequests' | 'employees';
export type PeopleScope = 'company' | 'team';

const COMPANY_WIDE: Record<PeopleArea, readonly PermissionKey[]> = {
  attendance: ['att.edit'],
  leaveBalances: ['lv.all', 'lv.pol'],
  leaveRequests: ['lv.all'],
  employees: ['pp.edit'],
};

type Viewer = Pick<AuthenticatedUser, 'id' | 'permissions'>;

export function scopeOf(viewer: Viewer, area: PeopleArea): PeopleScope {
  return COMPANY_WIDE[area].some((key) => viewer.permissions.has(key)) ? 'company' : 'team';
}

/** The same rule as a condition on users. */
export function peopleWhere(viewer: Viewer, area: PeopleArea): { managerId?: string } {
  return scopeOf(viewer, area) === 'company' ? {} : { managerId: viewer.id };
}
