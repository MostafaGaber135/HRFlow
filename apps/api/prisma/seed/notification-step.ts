// Seeds the design's notifications as message keys + parameters so the UI can render either language.
// Employee references in params (actorId) are replaced with the real user ids.
import type { SampleNotification } from './sample-data.js';
import { cairoInstant, type IdMap, type Transaction } from './seed-steps.js';

function resolveParams(
  notification: SampleNotification,
  userIds: IdMap,
): Record<string, string | number> {
  const params = { ...notification.params };
  for (const name of notification.employeeParams ?? []) {
    params[name] = userIds.get(String(params[name])) ?? '';
  }
  return params;
}

export async function createNotifications(
  tx: Transaction,
  companyId: string,
  userIds: IdMap,
  notifications: readonly SampleNotification[],
): Promise<void> {
  const requests = await tx.leaveRequest.findMany({
    where: { companyId },
    select: { id: true, code: true },
  });
  const requestIdByCode = new Map(requests.map((request) => [request.code, request.id]));
  await tx.notification.createMany({
    data: notifications.map((notification) => {
      const createdAt = cairoInstant(notification.at);
      return {
        companyId,
        recipientId: userIds.get(notification.recipientKey) ?? '',
        messageKey: notification.messageKey,
        params: resolveParams(notification, userIds),
        tone: notification.tone,
        entityType: notification.requestCode ? 'LeaveRequest' : null,
        entityId: notification.requestCode
          ? (requestIdByCode.get(notification.requestCode) ?? null)
          : null,
        readAt: notification.read ? createdAt : null,
        createdAt,
      };
    }),
  });
}
