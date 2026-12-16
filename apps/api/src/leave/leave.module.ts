// Leave: the home overview, requests with their attachments and comments, and the approvals queue.
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { AttachmentStorage } from './attachment-storage.js';
import { LeaveApprovalsController } from './leave-approvals.controller.js';
import { LeaveApprovalsService } from './leave-approvals.service.js';
import { LeaveOverviewService } from './leave-overview.service.js';
import { LeaveRequestsController } from './leave-requests.controller.js';
import { LeaveRequestsService } from './leave-requests.service.js';
import { LeaveSubmissionService } from './leave-submission.service.js';
import { LeaveController } from './leave.controller.js';

@Module({
  imports: [MailModule],
  controllers: [LeaveController, LeaveRequestsController, LeaveApprovalsController],
  providers: [
    AttachmentStorage,
    LeaveApprovalsService,
    LeaveOverviewService,
    LeaveRequestsService,
    LeaveSubmissionService,
  ],
})
export class LeaveModule {}
