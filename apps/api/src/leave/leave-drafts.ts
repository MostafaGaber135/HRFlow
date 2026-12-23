// A person's own draft, looked up the same way before it is edited, sent or discarded.
import { ApiException } from '../common/api-exception.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

const DRAFT_SELECT = {
  code: true,
  status: true,
  startDate: true,
  endDate: true,
  reason: true,
  attachmentStorageKey: true,
  leaveType: { select: { key: true } },
} as const;

/** Somebody else's request is "not found"; one that was sent meanwhile is refused as changed. */
export async function findOwnDraft(tx: TenantTransaction, userId: string, id: string) {
  const draft = await tx.leaveRequest.findFirst({ where: { id, userId }, select: DRAFT_SELECT });
  if (!draft) throw new ApiException('NOT_FOUND');
  if (draft.status !== 'draft') throw new ApiException('REQUEST_STATE_CHANGED');
  return draft;
}
