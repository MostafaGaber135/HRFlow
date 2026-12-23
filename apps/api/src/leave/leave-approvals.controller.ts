// /api/leave/approvals (lv.team or lv.all): the pending queue, the sidebar count and the two decisions. lv.all widens the
// queue from your own team to the whole company; rejecting needs a comment.
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  approveLeaveSchema,
  leaveRequestIdSchema,
  rejectLeaveSchema,
  type LeaveDecisionInput,
  type LeaveRequestDetail,
  type PendingApprovals,
  type PendingCount,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequireAnyPermission } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DEMO_TEXT } from '../demo/demo-text.js';
import { AllowedInDemo } from '../demo/demo-write.guard.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import { LeaveApprovalsService } from './leave-approvals.service.js';
import { LeaveRequestsService } from './leave-requests.service.js';

const idPipe = new ZodValidationPipe(leaveRequestIdSchema);

@Controller('leave/approvals')
@RequireAnyPermission('lv.team', 'lv.all')
export class LeaveApprovalsController {
  constructor(
    private readonly approvals: LeaveApprovalsService,
    private readonly requests: LeaveRequestsService,
  ) {}

  @Get()
  pending(@CurrentUser() actor: AuthenticatedUser): Promise<PendingApprovals> {
    return this.approvals.pending(actor);
  }

  @Get('count')
  pendingCount(@CurrentUser() actor: AuthenticatedUser): Promise<PendingCount> {
    return this.approvals.pendingCount(actor);
  }

  @AllowedInDemo()
  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  async approve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(approveLeaveSchema)) { comment }: LeaveDecisionInput,
  ): Promise<LeaveRequestDetail> {
    await this.approvals.decide(actor, id, {
      outcome: 'approved',
      comment: isDemoRequest() ? '' : comment,
    });
    return this.requests.detail(actor, id);
  }

  @AllowedInDemo()
  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  async reject(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(rejectLeaveSchema)) { comment }: LeaveDecisionInput,
  ): Promise<LeaveRequestDetail> {
    await this.approvals.decide(actor, id, {
      outcome: 'rejected',
      // A rejection needs a reason; in the demo it is the server's, never a visitor's words.
      comment: isDemoRequest() ? DEMO_TEXT.ar : comment,
    });
    return this.requests.detail(actor, id);
  }
}
