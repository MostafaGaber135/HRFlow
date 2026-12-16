// When a month ends, works out its attendance report and tells everyone who may open reports. The figures are kept
// in the audit log, so later changes to people or calendars do not rewrite what was reported.
import { Injectable } from '@nestjs/common';
import { isoDateInTimeZone } from '@hrflow/shared';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { addDays } from '../attendance/day-status.js';
import { Clock } from '../common/clock.js';
import { holdersOf } from '../notifications/notification-recipients.js';
import { loadAttendanceReport } from '../reports/report-loader.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';
import { isDone, lockCompany, markDone } from './once-per-period.js';

const CHECK_EVERY_MINUTES = 60;
const YEAR_AND_MONTH_LENGTH = 7;
const ACTION = 'report.monthly_generated';

@Injectable()
export class MonthlyReportJob implements CompanyJob {
  readonly name = 'monthly-report';
  readonly everyMilliseconds = minutes(CHECK_EVERY_MINUTES);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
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
    await this.publish(month, report.attendanceRate, {
      attendanceRate: report.attendanceRate,
      absenceRate: report.absenceRate,
      lateArrivals: report.lateArrivals,
      averageDailyHours: report.averageDailyHours,
    });
  }

  private async publish(
    month: string,
    rate: number,
    figures: Record<string, number | null>,
  ): Promise<void> {
    await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      if (await isDone(tx, ACTION, month)) return;
      await markDone(tx, ACTION, month, figures);
      const recipientIds = await holdersOf(tx, 'rp.view');
      await tx.notification.createMany({
        data: recipientIds.map((recipientId) => ({
          companyId: requireCompanyId(),
          recipientId,
          messageKey: 'reports.monthlyReady',
          params: { month, rate },
          createdAt: this.clock.now(),
        })),
      });
    });
  }
}
