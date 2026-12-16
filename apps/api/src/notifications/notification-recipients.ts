// Finds who should hear about something by permission, never by role name.
import type { PermissionKey } from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

/** Ids of the active people whose role grants `permission`, without `exceptId` (usually the one who acted). */
export async function holdersOf(
  tx: TenantTransaction,
  permission: PermissionKey,
  exceptId?: string,
): Promise<string[]> {
  const people = await tx.user.findMany({
    where: {
      ...(exceptId ? { id: { not: exceptId } } : {}),
      status: 'active',
      role: { permissions: { some: { permissionKey: permission } } },
    },
    select: { id: true },
  });
  return people.map((person) => person.id);
}
