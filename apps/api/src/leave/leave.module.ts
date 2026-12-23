// Leave: the home overview, requests with their attachments and comments, the approvals queue and HR's view of
// a person's annual-leave account.
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { AttachmentStorage } from './attachment-storage.js';
import { LeaveAccountsController } from './leave-accounts.controller.js';
import { LeaveAccountsService } from './leave-accounts.service.js';
import { LeaveApprovalsController } from './leave-approvals.controller.js';
import { LeaveApprovalsService } from './leave-approvals.service.js';
import { LeaveOverviewService } from './leave-overview.service.js';
import { LeaveRequestsController } from './leave-requests.controller.js';
import { LeaveRequestsService } from './leave-requests.service.js';
import { LeaveSubmissionService } from './leave-submission.service.js';
import { LeaveWithdrawalService } from './leave-withdrawal.service.js';
import { LeaveController } from './leave.controller.js';

@Module({
  imports: [MailModule],
  controllers: [
    LeaveController,
    LeaveRequestsController,
    LeaveApprovalsController,
    LeaveAccountsController,
  ],
  providers: [
    AttachmentStorage,
    LeaveAccountsService,
    LeaveApprovalsService,
    LeaveOverviewService,
    LeaveRequestsService,
    LeaveSubmissionService,
    LeaveWithdrawalService,
  ],
  exports: [AttachmentStorage],
})
export class LeaveModule {}
