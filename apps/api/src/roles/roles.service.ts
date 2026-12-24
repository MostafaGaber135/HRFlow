// Reads and saves the company's roles & permissions matrix through the tenant client, so only the caller's
// company is visible. A save is one transaction: grants replaced per role and one AuditLog row per changed role.
import { Injectable } from '@nestjs/common';
import {
  LOCKED_ROLE_KEY,
  ROLE_DISPLAY_ORDER,
  isPayrollPermission,
  roleKeySchema,
  type PermissionKey,
  type RoleSummary,
  type UpdateRolePermissions,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { knownPermissions } from '../auth/known-permissions.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { withLeaveRouting } from '../leave/leave-routing.js';
import { MailQueue } from '../mail/mail.queue.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantClient } from '../tenancy/tenant-prisma.service.js';

type TenantTransaction = Parameters<Parameters<TenantClient['$transaction']>[0]>[0];

const ROLE_WITH_GRANTS = {
  id: true,
  key: true,
  nameAr: true,
  nameEn: true,
  permissions: { select: { permissionKey: true } },
} as const;

interface StoredRole {
  id: string;
  key: string;
  nameAr: string;
  nameEn: string;
  permissions: { permissionKey: string }[];
}

function grantsOf(role: StoredRole): PermissionKey[] {
  return [...knownPermissions(role.permissions.map((grant) => grant.permissionKey))].sort();
}

function toSummary(role: StoredRole, isOwner: boolean): RoleSummary | null {
  const key = roleKeySchema.safeParse(role.key);
  if (!key.success) return null;
  return {
    id: role.id,
    key: key.data,
    name: { ar: role.nameAr, en: role.nameEn },
    locked: key.data === LOCKED_ROLE_KEY,
    payrollEditable: isOwner && key.data === LOCKED_ROLE_KEY,
    permissions: grantsOf(role),
  };
}

const sameGrants = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length &&
  [...left].sort().every((key, index) => key === [...right].sort()[index]);

/** Payroll goes to the admin role only, and only the owner opens or closes it; the rest of that role never changes. */
function assertMayChange(
  roleKey: string,
  before: readonly PermissionKey[],
  after: readonly PermissionKey[],
  isOwner: boolean,
): void {
  if (roleKey !== LOCKED_ROLE_KEY) {
    if (after.some(isPayrollPermission)) throw new ApiException('FORBIDDEN');
    return;
  }
  const others = (keys: readonly PermissionKey[]) =>
    keys.filter((key) => !isPayrollPermission(key));
  if (!sameGrants(others(before), others(after))) throw new ApiException('ROLE_LOCKED');
  if (!isOwner) throw new ApiException('FORBIDDEN');
}

@Injectable()
export class RolesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly mails: MailQueue,
  ) {}

  async list(actor: Pick<AuthenticatedUser, 'id'>): Promise<RoleSummary[]> {
    const { db } = this.tenant;
    const isOwner = (await db.user.count({ where: { id: actor.id, isOwner: true } })) > 0;
    const roles = await db.role.findMany({ select: ROLE_WITH_GRANTS });
    return roles
      .flatMap((role) => toSummary(role, isOwner) ?? [])
      .sort(
        (left, right) =>
          ROLE_DISPLAY_ORDER.indexOf(left.key) - ROLE_DISPLAY_ORDER.indexOf(right.key),
      );
  }

  async updatePermissions(
    input: UpdateRolePermissions,
    actor: Pick<AuthenticatedUser, 'id'>,
  ): Promise<RoleSummary[]> {
    const { mails } = await this.changeGrants(async (tx) => {
      const isOwner = (await tx.user.count({ where: { id: actor.id, isOwner: true } })) > 0;
      const stored = await tx.role.findMany({
        where: { id: { in: input.roles.map((role) => role.roleId) } },
        select: ROLE_WITH_GRANTS,
      });
      // Another company's role id is simply not found: the tenant client never returns it (no IDOR).
      if (stored.length !== input.roles.length) throw new ApiException('NOT_FOUND');
      for (const change of input.roles) {
        const role = stored.find((candidate) => candidate.id === change.roleId);
        if (role) await this.replaceGrants(tx, role, change.permissions, { id: actor.id, isOwner });
      }
    });
    await this.mails.addQuietly(mails);
    return this.list(actor);
  }

  /** Taking or giving the right to approve can move pending leave requests to somebody else. */
  private changeGrants(change: (tx: TenantTransaction) => Promise<void>) {
    return this.tenant.db.$transaction((tx) =>
      withLeaveRouting(tx, this.clock.now(), () => change(tx)),
    );
  }

  private async replaceGrants(
    tx: TenantTransaction,
    role: StoredRole,
    permissions: PermissionKey[],
    actor: { id: string; isOwner: boolean },
  ): Promise<void> {
    const before = grantsOf(role);
    if (sameGrants(before, permissions)) return;
    assertMayChange(role.key, before, permissions, actor.isOwner);
    await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    // companyId comes from the verified token (and the tenant client pins it again), never from the request body.
    const companyId = requireCompanyId();
    await tx.rolePermission.createMany({
      data: permissions.map((permissionKey) => ({ companyId, roleId: role.id, permissionKey })),
    });
    await tx.auditLog.create({
      data: {
        companyId,
        actorId: actor.id,
        action: 'role.permissions_updated',
        entityType: 'role',
        entityId: role.id,
        before: { permissions: before },
        after: { permissions: [...permissions].sort() },
      },
    });
  }
}
