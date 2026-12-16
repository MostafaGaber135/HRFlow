// "3 new employees joined this month", for the people who manage employees. A newer count replaces the unread
// older one, so adding ten people leaves one notification and not ten.
import { isoDateInTimeZone } from '@hrflow/shared';
import { asDbDate } from '../attendance/day-status.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { holdersOf } from './notification-recipients.js';

const MESSAGE_KEY = 'employees.joined';
const YEAR_AND_MONTH_LENGTH = 7;

export async function notifyAboutJoiners(
  tx: TenantTransaction,
  actorId: string,
  now: Date,
): Promise<void> {
  const { timeZone } = await tx.company.findFirstOrThrow({ select: { timeZone: true } });
  const today = isoDateInTimeZone(now, timeZone);
  const monthStart = asDbDate(`${today.slice(0, YEAR_AND_MONTH_LENGTH)}-01`);
  const count = await tx.user.count({
    where: { status: 'active', joinedOn: { gte: monthStart, lte: asDbDate(today) } },
  });
  const recipientIds = await holdersOf(tx, 'pp.edit', actorId);
  if (count === 0 || recipientIds.length === 0) return;
  await tx.notification.deleteMany({
    where: { recipientId: { in: recipientIds }, messageKey: MESSAGE_KEY, readAt: null },
  });
  await tx.notification.createMany({
    data: recipientIds.map((recipientId) => ({
      companyId: requireCompanyId(),
      recipientId,
      messageKey: MESSAGE_KEY,
      params: { count },
      createdAt: now,
    })),
  });
}
