// /api/leave: for now the home screen's read-only summary (lv.req). Requests and approvals come with the
// leave screens.
import { Controller, Get } from '@nestjs/common';
import type { LeaveOverview } from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { LeaveOverviewService } from './leave-overview.service.js';

@Controller('leave')
export class LeaveController {
  constructor(private readonly overviews: LeaveOverviewService) {}

  @Get('overview')
  @RequirePermissions('lv.req')
  overview(@CurrentUser() actor: AuthenticatedUser): Promise<LeaveOverview> {
    return this.overviews.overview(actor);
  }
}
