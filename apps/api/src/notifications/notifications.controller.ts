// /api/notifications: Phase 2 exposes only the unread count for the top-bar bell; the panel arrives in Phase 7.
// Reads through the tenant client, so the count can never include another company's rows.
import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';

export interface UnreadCount {
  unread: number;
}

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly tenant: TenantPrismaService) {}

  @Get('unread-count')
  @AnyAuthenticated()
  async unreadCount(@CurrentUser() user: AuthenticatedUser): Promise<UnreadCount> {
    const unread = await this.tenant.db.notification.count({
      where: { recipientId: user.id, readAt: null },
    });
    return { unread };
  }
}
