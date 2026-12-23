// Who decides a person's leave, worked out from people and permissions every time it is asked, never stored: the
// form, the request, the approvals queue, the count in the menu and the notices all read it from here (BUG-E2, E5).
import type { LeaveApprover } from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { PERSON_SELECT, toPerson } from './leave-mapper.js';

export interface ApproverRoute extends LeaveApprover {
  /** Everybody the request waits for; empty when it is approved by itself. */
  ids: readonly string[];
}

/** An invited person cannot sign in yet, so nothing may wait for them. */
const CAN_ACT = { status: 'active' as const, awaitingPassword: false };
const allowed = (...keys: string[]) => ({
  role: { permissions: { some: { permissionKey: { in: keys } } } },
});

/**
 * The line manager when they are active and may approve; otherwise every other active person with lv.all. Nobody
 * decides their own request, so when that leaves no one the request is approved by itself.
 */
export async function loadApproverRoutes(
  db: TenantTransaction,
  userIds: readonly string[],
): Promise<Map<string, ApproverRoute>> {
  if (userIds.length === 0) return new Map();
  const [people, admins] = await Promise.all([
    db.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { id: true, managerId: true },
    }),
    db.user.findMany({
      where: { ...CAN_ACT, ...allowed('lv.all') },
      select: PERSON_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
  ]);
  const managers = await db.user.findMany({
    where: {
      id: { in: people.flatMap(({ managerId }) => managerId ?? []) },
      ...CAN_ACT,
      ...allowed('lv.team', 'lv.all'),
    },
    select: PERSON_SELECT,
  });
  const routeOf = (id: string, managerId: string | null): ApproverRoute => {
    const manager = managers.find((row) => row.id === managerId && row.id !== id);
    if (manager) return { kind: 'manager', person: toPerson(manager), ids: [manager.id] };
    const others = admins.filter((row) => row.id !== id);
    const [only] = others;
    if (!only) return { kind: 'automatic', person: null, ids: [] };
    return {
      kind: 'admins',
      person: others.length === 1 ? toPerson(only) : null,
      ids: others.map((row) => row.id),
    };
  };
  return new Map(people.map(({ id, managerId }) => [id, routeOf(id, managerId)]));
}

const NOBODY: ApproverRoute = { kind: 'automatic', person: null, ids: [] };

export async function loadApproverRoute(
  db: TenantTransaction,
  userId: string,
): Promise<ApproverRoute> {
  return (await loadApproverRoutes(db, [userId])).get(userId) ?? NOBODY;
}

/** Without the ids: what the reader is told. */
export function toApprover({ kind, person }: ApproverRoute): LeaveApprover {
  return { kind, person };
}
