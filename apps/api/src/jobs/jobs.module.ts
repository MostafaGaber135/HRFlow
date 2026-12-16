// Background jobs: check-in reminders, the monthly report and the yearly leave carry-over.
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { CheckInReminderJob } from './check-in-reminder.job.js';
import { JobsService } from './jobs.service.js';
import { LeaveCarryOverJob } from './leave-carry-over.job.js';
import { MonthlyReportJob } from './monthly-report.job.js';

@Module({
  imports: [MailModule],
  providers: [JobsService, CheckInReminderJob, MonthlyReportJob, LeaveCarryOverJob],
})
export class JobsModule {}
