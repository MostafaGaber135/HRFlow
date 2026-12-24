// Payroll entries of the activity log. They say who changed what, for whom and in which month, and never an amount or
// a reason, so nobody learns a salary from the log.
import type { AuditAction } from '@hrflow/shared';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

export type PayrollAction = Extract<AuditAction, `payroll.${string}`>;

export async function auditPayroll(
  tx: Pick<TenantTransaction, 'auditLog'>,
  /** `about`: a person's id, or the month. */
  entry: { actorId: string; action: PayrollAction; about: string; month?: string; at: Date },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      companyId: requireCompanyId(),
      actorId: entry.actorId,
      action: entry.action,
      entityType: 'payroll',
      entityId: entry.about,
      ...(entry.month ? { after: { month: entry.month } } : {}),
      createdAt: entry.at,
    },
  });
}
