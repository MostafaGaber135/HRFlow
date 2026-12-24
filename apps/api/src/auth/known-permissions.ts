// Turns permission keys stored in the database into the known PermissionKey set, dropping any unknown key
// (a key removed from the catalogue grants nothing). knownPermissions(['lv.req', 'old.key']) -> Set {'lv.req'}.
import { effectivePermissions, permissionKeySchema, type PermissionKey } from '@hrflow/shared';

export function knownPermissions(keys: readonly string[]): ReadonlySet<PermissionKey> {
  return new Set(
    keys.flatMap((key) => {
      const parsed = permissionKeySchema.safeParse(key);
      return parsed.success ? [parsed.data] : [];
    }),
  );
}

interface PermissionHolder {
  isOwner: boolean;
  role: { key: string; permissions: readonly { permissionKey: string }[] };
}

/** What a signed-in person may do: their role's grants, and payroll for the owner (packages/shared permissions.ts). */
export function permissionsOf({ isOwner, role }: PermissionHolder): ReadonlySet<PermissionKey> {
  const granted = knownPermissions(role.permissions.map((grant) => grant.permissionKey));
  return effectivePermissions(granted, { roleKey: role.key, isOwner });
}
