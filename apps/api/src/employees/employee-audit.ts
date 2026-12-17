// One audit-log entry about an employee, written in the same transaction as the change it records.
// Callers pass views without secrets: never a password hash or an invite token.
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

export interface EmployeeAuditEntry {
  actorId: string;
  action: string;
  entityId: string;
  before: Prisma.InputJsonValue | null;
  after: Prisma.InputJsonValue;
}

export async function auditEmployee(
  tx: TenantTransaction,
  { actorId, action, entityId, before, after }: EmployeeAuditEntry,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      ...{ companyId: requireCompanyId(), actorId, action },
      ...{ entityType: 'employee', entityId },
      ...(before ? { before } : {}),
      after,
    },
  });
}
