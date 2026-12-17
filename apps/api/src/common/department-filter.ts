// The department filter of the employee list, team attendance and reports as a query condition: one department,
// the people without one ("none"), or everyone.
import { NO_DEPARTMENT, type DepartmentFilter } from '@hrflow/shared';

export function departmentWhere(filter: DepartmentFilter): { departmentId?: string | null } {
  if (filter === undefined) return {};
  return { departmentId: filter === NO_DEPARTMENT ? null : filter };
}
