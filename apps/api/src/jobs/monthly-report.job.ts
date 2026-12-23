// When a month ends, works out its attendance report and tells everyone who may open reports, each with the rate of
// the people they may see. The company's figures are kept in the audit log, so later changes to people or calendars do not rewrite what was reported.
import { Injectable } from '@nestjs/common';
import { isoDateInTimeZone } from '@hrflow/shared';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { addDays } from '../attendance/day-status.js';
import { Clock } from '../common/clock.js';
import { MailQueue } from '../mail/mail.queue.js';
import { holdersOf } from '../notifications/notification-recipients.js';
import { notify } from '../notifications/notify.js';
import { loadAttendanceReport, type ReportPeriod } from '../reports/report-loader.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';
import { isDone, markDone } from './once-per-period.js';

const CHECK_EVERY_MINUTES = 60;
const YEAR_AND_MONTH_LENGTH = 7;
const ACTION = 'report.monthly_generated';

interface Notice {
  recipientIds: string[];
  rate: number;
}

@Injectable()
export class MonthlyReportJob implements CompanyJob {
  readonly name = 'monthly-report';
  readonly everyMilliseconds = minutes(CHECK_EVERY_MINUTES);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly mails: MailQueue,
  ) {}

  async run(): Promise<void> {
    const { db } = this.tenant;
    const { timeZone, calendar } = await loadAttendancePolicy(db);
    const thisMonth = isoDateInTimeZone(this.clock.now(), timeZone).slice(0, YEAR_AND_MONTH_LENGTH);
    const to = addDays(`${thisMonth}-01`, -1);
    const month = to.slice(0, YEAR_AND_MONTH_LENGTH);
    if (await isDone(db, ACTION, month)) return;
    const company = await db.company.findFirstOrThrow({ select: { createdAt: true } });
    if (isoDateInTimeZone(company.createdAt, timeZone) > to) return;
    const period = { from: `${month}-01`, to, lastFinishedDay: to, calendar };
    const report = await loadAttendanceReport(db, period);
    if (!report || report.attendanceRate === null) return;
    const figures = {
      attendanceRate: report.attendanceRate,
      absenceRate: report.absenceRate,
      lateArrivals: report.lateArrivals,
      averageDailyHours: report.averageDailyHours,
    };
    await this.publish(month, figures, await this.notices(period, report.attendanceRate));
  }

  /** The company's rate goes only to those who see everyone's attendance; a manager gets their team's, if any. */
  private async notices(period: ReportPeriod, companyRate: number): Promise<Notice[]> {
    const { db } = this.tenant;
    const [readers, companyWide] = await Promise.all([
      holdersOf(db, 'rp.view'),
      holdersOf(db, 'att.edit'),
    ]);
    const notices: Notice[] = [
      { recipientIds: readers.filter((id) => companyWide.includes(id)), rate: companyRate },
    ];
    for (const managerId of readers.filter((id) => !companyWide.includes(id))) {
      const team = await loadAttendanceReport(db, period, undefined, { managerId });
      const rate = team?.attendanceRate ?? null;
      if (rate !== null) notices.push({ recipientIds: [managerId], rate });
    }
    return notices;
  }

  private async publish(
    month: string,
    figures: Record<string, number | null>,
    notices: readonly Notice[],
  ): Promise<void> {
    const mails = await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      if (await isDone(tx, ACTION, month)) return [];
      await markDone(tx, ACTION, month, figures);
      const queued = [];
      for (const { recipientIds, rate } of notices)
        queued.push(
          ...(await notify(tx, {
            recipientIds,
            messageKey: 'reports.monthlyReady',
            params: { month, rate },
            at: this.clock.now(),
          })),
        );
      return queued;
    });
    await this.mails.addQuietly(mails);
  }
}
