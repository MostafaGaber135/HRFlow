// /api/leave/overview: the home screen's read-only summary; /api/leave/balances: My balances (both lv.req, both the
// caller's own). Requests and approvals have their own controllers.
import { Controller, Get } from '@nestjs/common';
import type { LeaveOverview, MyLeaveBalances } from '@hrflow/shared';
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

  @Get('balances')
  @RequirePermissions('lv.req')
  balances(@CurrentUser() actor: AuthenticatedUser): Promise<MyLeaveBalances> {
    return this.overviews.balances(actor);
  }
}
