// Writes notifications and says which of them also go out by e-mail, following each person's choices. Call it
// inside the transaction of the change; queue the returned mails after that transaction has committed.
import {
  readNotificationPreferences,
  TOPIC_BY_NOTIFICATION,
  type NotificationKey,
} from '@hrflow/shared';
import type { NotificationTone, Prisma } from '../generated/prisma/client.js';
import type { MailTask } from '../mail/mail-task.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

interface NewNotification {
  recipientIds: readonly string[];
  messageKey: NotificationKey;
  params: Prisma.InputJsonObject;
  tone?: NotificationTone;
  entity?: { type: string; id: string };
  at: Date;
}

export async function notify(
  tx: TenantTransaction,
  { recipientIds, messageKey, params, tone, entity, at }: NewNotification,
): Promise<MailTask[]> {
  if (recipientIds.length === 0) return [];
  const topic = TOPIC_BY_NOTIFICATION[messageKey];
  const people = await tx.user.findMany({
    where: { id: { in: [...recipientIds] } },
    select: { id: true, notificationPreferences: true, emailVerifiedAt: true },
  });
  const rows = people.map(({ id, notificationPreferences, emailVerifiedAt }) => {
    const channels = topic && readNotificationPreferences(notificationPreferences)[topic];
    return {
      id: crypto.randomUUID(),
      recipientId: id,
      // Kept even when hidden: the row is also the mark that this person was already handled.
      inApp: channels?.inApp ?? true,
      byMail: channels !== undefined && channels.email && emailVerifiedAt !== null,
    };
  });
  await tx.notification.createMany({
    data: rows.map(({ id, recipientId, inApp }) => ({
      ...{ id, recipientId, inApp, messageKey, params },
      companyId: requireCompanyId(),
      ...(tone ? { tone } : {}),
      ...(entity ? { entityType: entity.type, entityId: entity.id } : {}),
      createdAt: at,
    })),
  });
  return rows
    .filter(({ byMail }) => byMail)
    .map(({ id }) => ({ kind: 'notification', notificationId: id }));
}
