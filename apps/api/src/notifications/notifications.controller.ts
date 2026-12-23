// /api/notifications: the signed-in person's own notifications. No permission key is needed: everyone has some,
// and the service never looks at anyone else's.
import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import type { NotificationList, UnreadCount } from '@hrflow/shared';
import { z } from 'zod';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
@AnyAuthenticated()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() actor: AuthenticatedUser): Promise<NotificationList> {
    return this.notifications.list(actor);
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() actor: AuthenticatedUser): Promise<UnreadCount> {
    return this.notifications.unreadCount(actor);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  markAllRead(@CurrentUser() actor: AuthenticatedUser): Promise<void> {
    return this.notifications.markAllRead(actor);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ZodValidationPipe(z.uuid())) id: string,
  ): Promise<void> {
    return this.notifications.markRead(actor, id);
  }

  /** Undoes the last clear. */
  @Post('restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  restore(@CurrentUser() actor: AuthenticatedUser): Promise<void> {
    return this.notifications.restore(actor);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  clear(@CurrentUser() actor: AuthenticatedUser): Promise<void> {
    return this.notifications.clear(actor);
  }
}
