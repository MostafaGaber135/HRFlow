// Background jobs: check-in reminders, the monthly report, leave requests that wait or that nobody can decide, and
// the public demo's hourly reset.
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { CheckInReminderJob } from './check-in-reminder.job.js';
import { DemoAccessModule } from '../demo/demo-access.module.js';
import { DemoResetJob } from './demo-reset.job.js';
import { JobsService } from './jobs.service.js';
import { LeaveRemindersJob } from './leave-reminders.job.js';
import { LeaveRoutingJob } from './leave-routing.job.js';
import { MonthlyReportJob } from './monthly-report.job.js';

@Module({
  imports: [MailModule, DemoAccessModule],
  providers: [
    JobsService,
    CheckInReminderJob,
    MonthlyReportJob,
    LeaveRoutingJob,
    LeaveRemindersJob,
    DemoResetJob,
  ],
})
export class JobsModule {}
