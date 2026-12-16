// Permission checks for the web app: can(permissions, 'pp.roles') and the useCan('pp.roles') hook.
// They only decide what to show; the API enforces every permission again on the server.
import type { PermissionKey } from '@hrflow/shared';
import { useSessionStore } from '@/features/auth/session-store';

/** True when every key is granted. */
export function can(
  permissions: readonly PermissionKey[] | undefined,
  ...keys: [PermissionKey, ...PermissionKey[]]
): boolean {
  return permissions !== undefined && keys.every((key) => permissions.includes(key));
}

/** True when at least one key is granted. */
export function canAny(
  permissions: readonly PermissionKey[] | undefined,
  keys: readonly PermissionKey[],
): boolean {
  return permissions !== undefined && keys.some((key) => permissions.includes(key));
}

/** Re-renders when the signed-in user's permissions change (for example after a refresh). */
export function useCan(...keys: [PermissionKey, ...PermissionKey[]]): boolean {
  const permissions = useSessionStore((state) => state.session?.user.permissions);
  return can(permissions, ...keys);
}
