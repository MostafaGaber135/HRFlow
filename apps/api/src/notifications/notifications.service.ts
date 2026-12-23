// The caller's own notifications: the newest fifty, the unread count, marking as read and clearing. Every query is
// filtered by recipient as well as company, so nobody can read or change another person's.
import { Injectable } from '@nestjs/common';
import {
  NOTIFICATION_KEYS,
  NOTIFICATION_LIST_LIMIT,
  notificationKeySchema,
  notificationParamsSchema,
  type NotificationItem,
  type NotificationList,
  type UnreadCount,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import type { Notification, Prisma } from '../generated/prisma/client.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';

const LEAVE_ENTITY = 'LeaveRequest';

interface Lookups {
  names: ReadonlyMap<string, { ar: string; en: string }>;
  requestOwners: ReadonlyMap<string, string>;
}

function ownedBy(actor: AuthenticatedUser): Prisma.NotificationWhereInput {
  return {
    recipientId: actor.id,
    inApp: true,
    clearedAt: null,
    messageKey: { in: [...NOTIFICATION_KEYS] },
  };
}

function actorIdOf({ params }: Notification): string | undefined {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) return undefined;
  return typeof params.actorId === 'string' ? params.actorId : undefined;
}

function toItem(row: Notification, { names, requestOwners }: Lookups): NotificationItem {
  const ownerId = row.entityId ? requestOwners.get(row.entityId) : undefined;
  return {
    id: row.id,
    messageKey: notificationKeySchema.parse(row.messageKey),
    params: notificationParamsSchema.catch({}).parse(row.params),
    actorName: names.get(actorIdOf(row) ?? '') ?? null,
    tone: row.tone,
    request:
      row.entityId && ownerId ? { id: row.entityId, own: ownerId === row.recipientId } : null,
    at: row.createdAt.toISOString(),
    read: row.readAt !== null,
  };
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async list(actor: AuthenticatedUser): Promise<NotificationList> {
    const rows = await this.tenant.db.notification.findMany({
      where: ownedBy(actor),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: NOTIFICATION_LIST_LIMIT,
    });
    const lookups = await this.lookupsFor(rows);
    return { items: rows.map((row) => toItem(row, lookups)) };
  }

  async unreadCount(actor: AuthenticatedUser): Promise<UnreadCount> {
    const unread = await this.tenant.db.notification.count({
      where: { ...ownedBy(actor), readAt: null },
    });
    return { unread };
  }

  async markRead(actor: AuthenticatedUser, id: string): Promise<void> {
    const row = await this.tenant.db.notification.findFirst({
      where: { ...ownedBy(actor), id },
      select: { id: true },
    });
    if (!row) throw new ApiException('NOT_FOUND');
    await this.tenant.db.notification.updateMany({
      where: { id, recipientId: actor.id, readAt: null },
      data: { readAt: this.clock.now() },
    });
  }

  async markAllRead(actor: AuthenticatedUser): Promise<void> {
    await this.tenant.db.notification.updateMany({
      where: { recipientId: actor.id, readAt: null },
      data: { readAt: this.clock.now() },
    });
  }

  /** Hides them all. What an earlier clear hid is deleted now: only the last one can be undone. */
  async clear(actor: AuthenticatedUser): Promise<void> {
    const mine = { recipientId: actor.id };
    await this.tenant.db.$transaction(async (tx) => {
      // A second click on "Clear" must not throw away what the first one hid.
      if ((await tx.notification.count({ where: { ...mine, clearedAt: null } })) === 0) return;
      await tx.notification.deleteMany({ where: { ...mine, clearedAt: { not: null } } });
      await tx.notification.updateMany({ where: mine, data: { clearedAt: this.clock.now() } });
    });
  }

  /** Brings back what the last clear hid. */
  async restore(actor: AuthenticatedUser): Promise<void> {
    await this.tenant.db.notification.updateMany({
      where: { recipientId: actor.id, clearedAt: { not: null } },
      data: { clearedAt: null },
    });
  }

  private async lookupsFor(rows: readonly Notification[]): Promise<Lookups> {
    const actorIds = rows.flatMap((row) => actorIdOf(row) ?? []);
    const requestIds = rows.flatMap((row) =>
      row.entityType === LEAVE_ENTITY && row.entityId ? [row.entityId] : [],
    );
    const [people, requests] = await Promise.all([
      this.tenant.db.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, nameAr: true, nameEn: true },
      }),
      this.tenant.db.leaveRequest.findMany({
        where: { id: { in: requestIds } },
        select: { id: true, userId: true },
      }),
    ]);
    return {
      names: new Map(people.map(({ id, nameAr, nameEn }) => [id, { ar: nameAr, en: nameEn }])),
      requestOwners: new Map(requests.map(({ id, userId }) => [id, userId])),
    };
  }
}
