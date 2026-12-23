// Who may be somebody's line manager: an active person of the same company, never themselves, and nobody who already
// reports to them through any number of steps.
import { ApiException } from '../common/api-exception.js';
import { lockCompany } from '../tenancy/lock-company.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

/** Takes the company lock, so two edits at the same moment cannot close a circle together. */
export async function assertLineManager(
  tx: TenantTransaction,
  managerId: string,
  employeeId?: string,
): Promise<void> {
  const refused = () => new ApiException('VALIDATION_FAILED', { managerId: 'invalid' });
  await lockCompany(tx);
  const manager = await tx.user.findFirst({
    where: { id: managerId, status: 'active', awaitingPassword: false },
    select: { id: true },
  });
  if (!manager) throw refused();
  if (!employeeId) return;
  const people = await tx.user.findMany({ select: { id: true, managerId: true } });
  const managerOf = new Map(people.map((person) => [person.id, person.managerId]));
  const seen = new Set<string>();
  for (let id: string | null = managerId; id && !seen.has(id); id = managerOf.get(id) ?? null) {
    if (id === employeeId) throw refused();
    seen.add(id);
  }
}
