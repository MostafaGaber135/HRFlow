// Turns permission keys stored in the database into the known PermissionKey set, dropping any unknown key
// (a key removed from the catalogue grants nothing). knownPermissions(['lv.req', 'old.key']) -> Set {'lv.req'}.
import { permissionKeySchema, type PermissionKey } from '@hrflow/shared';

export function knownPermissions(keys: readonly string[]): ReadonlySet<PermissionKey> {
  return new Set(
    keys.flatMap((key) => {
      const parsed = permissionKeySchema.safeParse(key);
      return parsed.success ? [parsed.data] : [];
    }),
  );
}
