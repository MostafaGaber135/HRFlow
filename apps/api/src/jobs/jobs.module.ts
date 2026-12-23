// Background jobs: check-in reminders, the monthly report and leave requests nobody can decide.
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { CheckInReminderJob } from './check-in-reminder.job.js';
import { JobsService } from './jobs.service.js';
import { LeaveRoutingJob } from './leave-routing.job.js';
import { MonthlyReportJob } from './monthly-report.job.js';

@Module({
  imports: [MailModule],
  providers: [JobsService, CheckInReminderJob, MonthlyReportJob, LeaveRoutingJob],
})
export class JobsModule {}
