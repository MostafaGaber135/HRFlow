// What a leave action leaves behind: audit rows (the request's history on screen) and notifications stored as a
// message key plus parameters. Always called inside the transaction that made the change.
import type { LeaveEvent, RequestStatus } from '@hrflow/shared';
import type { NotificationTone } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

export const LEAVE_ENTITY = 'LeaveRequest';
export const LEAVE_ACTION_PREFIX = 'leave_request.';

export interface LeaveEventEntry {
  event: LeaveEvent;
  before?: RequestStatus;
  after: RequestStatus;
}

/** Entries of one action get times one millisecond apart, so the history keeps their order. */
export async function recordLeaveEvents(
  tx: TenantTransaction,
  actorId: string,
  requestId: string,
  at: Date,
  entries: readonly LeaveEventEntry[],
): Promise<void> {
  await tx.auditLog.createMany({
    data: entries.map(({ event, before, after }, index) => ({
      companyId: requireCompanyId(),
      actorId,
      action: `${LEAVE_ACTION_PREFIX}${event}`,
      entityType: LEAVE_ENTITY,
      entityId: requestId,
      ...(before ? { before: { status: before } } : {}),
      after: { status: after },
      createdAt: new Date(at.getTime() + index),
    })),
  });
}

interface LeaveNotification {
  recipientIds: readonly string[];
  messageKey: 'leave.submitted' | 'leave.approved' | 'leave.rejected' | 'leave.commented';
  params: Record<string, string>;
  tone: NotificationTone;
  requestId: string;
  at: Date;
}

export async function notifyAboutLeave(
  tx: TenantTransaction,
  { recipientIds, messageKey, params, tone, requestId, at }: LeaveNotification,
): Promise<void> {
  await tx.notification.createMany({
    data: recipientIds.map((recipientId) => ({
      companyId: requireCompanyId(),
      recipientId,
      messageKey,
      params,
      tone,
      entityType: LEAVE_ENTITY,
      entityId: requestId,
      createdAt: at,
    })),
  });
}

/** The line manager, or every active admin (lv.all) when the person has no manager. Never the person. */
export async function reviewersOf(tx: TenantTransaction, userId: string): Promise<string[]> {
  const person = await tx.user.findFirstOrThrow({
    where: { id: userId },
    select: { managerId: true },
  });
  if (person.managerId) return [person.managerId];
  const admins = await tx.user.findMany({
    where: {
      id: { not: userId },
      status: 'active',
      role: { permissions: { some: { permissionKey: 'lv.all' } } },
    },
    select: { id: true },
  });
  return admins.map((admin) => admin.id);
}
