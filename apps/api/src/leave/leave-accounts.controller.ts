// /api/employees/:id/leave-account: one person's annual-leave account and HR's manual adjustments (lv.pol).
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  employeeIdSchema,
  leaveAdjustmentInputSchema,
  type LeaveAccountView,
  type LeaveAdjustmentInput,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LeaveAccountsService } from './leave-accounts.service.js';

const idPipe = new ZodValidationPipe(employeeIdSchema);

@Controller('employees/:id/leave-account')
export class LeaveAccountsController {
  constructor(private readonly accounts: LeaveAccountsService) {}

  @Get()
  @RequirePermissions('lv.pol')
  account(@Param('id', idPipe) id: string): Promise<LeaveAccountView> {
    return this.accounts.account(id);
  }

  @Post('adjustments')
  @RequirePermissions('lv.pol')
  adjust(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(leaveAdjustmentInputSchema)) input: LeaveAdjustmentInput,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<LeaveAccountView> {
    return this.accounts.adjust(actor, id, input);
  }
}
