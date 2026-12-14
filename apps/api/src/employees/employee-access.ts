// Who may manage whom. Holding pp.edit is not enough on its own: an actor may only add, edit, assign or
// (de)activate people whose role grants nothing the actor lacks, so pp.edit can never be used to escalate.
import type { PermissionKey } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';

/** True when every permission of the role is also held by the actor. */
export function canManageRole(
  actorPermissions: ReadonlySet<PermissionKey>,
  rolePermissions: Iterable<PermissionKey>,
): boolean {
  return [...rolePermissions].every((key) => actorPermissions.has(key));
}

export function assertCanManageRole(
  actorPermissions: ReadonlySet<PermissionKey>,
  rolePermissions: Iterable<PermissionKey>,
): void {
  if (!canManageRole(actorPermissions, rolePermissions)) throw new ApiException('FORBIDDEN');
}
