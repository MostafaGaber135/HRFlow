// Jobs that act once per month or year leave an audit row written by the system (no actor) in the same
// transaction as their work. The row is both the history and the "already done" mark.
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

const ENTITY_TYPE = 'job';

export async function isDone(
  db: TenantTransaction,
  action: string,
  period: string,
): Promise<boolean> {
  const marks = await db.auditLog.count({
    where: { entityType: ENTITY_TYPE, entityId: period, action },
  });
  return marks > 0;
}

export async function markDone(
  tx: TenantTransaction,
  action: string,
  period: string,
  after: Prisma.InputJsonObject,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      companyId: requireCompanyId(),
      action,
      entityType: ENTITY_TYPE,
      entityId: period,
      after,
    },
  });
}

/** Two servers may reach the same company together; the second waits here and then sees the mark. */
export async function lockCompany(tx: TenantTransaction): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "Company" WHERE "id" = ${requireCompanyId()}::uuid FOR UPDATE`;
}
