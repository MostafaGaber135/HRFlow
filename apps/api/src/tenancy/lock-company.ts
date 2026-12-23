// One change at a time inside a company, for rules that read several rows before they write.
import { requireCompanyId } from './request-context.js';
import type { TenantTransaction } from './tenant-prisma.service.js';

/** The second transaction waits here until the first one ends, and then sees what it did. */
export async function lockCompany(tx: TenantTransaction): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "Company" WHERE "id" = ${requireCompanyId()}::uuid FOR UPDATE`;
}
