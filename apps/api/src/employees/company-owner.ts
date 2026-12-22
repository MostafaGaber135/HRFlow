// The company's owner is protected from the other admins: nobody but the owner may change their role, status or
// address (409 OWNER_PROTECTED). What the owner may not do to themselves is CANNOT_CHANGE_SELF, as for everybody.
import type { EmployeeInput, EmployeeRow } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';

/** What a change would set; only these three are the owner's alone. */
type ProtectedFields = Pick<EmployeeInput, 'roleId' | 'email' | 'active'>;

export function assertOwnerKept(
  employee: EmployeeRow,
  change: Partial<ProtectedFields>,
  actor: AuthenticatedUser,
): void {
  if (!employee.isOwner || employee.id === actor.id) return;
  const active = employee.status !== 'inactive';
  const kept =
    (change.roleId ?? employee.role.id) === employee.role.id &&
    (change.email ?? employee.email) === employee.email &&
    (change.active ?? active) === active;
  if (!kept) throw new ApiException('OWNER_PROTECTED');
}
