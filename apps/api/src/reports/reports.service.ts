// The attendance report of the caller's company for the last 7, 30 or 90 days, and the same report as a file.
// Both reports cover the people the viewer may see (authorization/people-scope.ts), in the page and in the file.
import { Injectable } from '@nestjs/common';
import {
  clockTimeInTimeZone,
  isoDateInTimeZone,
  type AttendanceReport,
  type IsoDate,
  type LeaveBalanceReport,
  type LeaveBalanceReportExportQuery,
  type LeaveBalanceReportQuery,
  type ReportExportQuery,
  type ReportQuery,
} from '@hrflow/shared';
import { loadAttendancePolicy, type AttendancePolicy } from '../attendance/attendance-policy.js';
import { addDays } from '../attendance/day-status.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { peopleWhere } from '../authorization/people-scope.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { RateLimiter, type RateRule } from '../security/rate-limiter.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { toReportDocument } from './report-document.js';
import { writeReportExcel } from './report-excel.js';
import { writeLeaveBalanceExcel } from './leave-balance-excel.js';
import { loadLeaveBalanceReport } from './leave-balance-report.js';
import { loadAttendanceReport } from './report-loader.js';
import { writeReportPdf } from './report-pdf.js';

/** Building a file is the heaviest request there is, so one person may not flood the server with them. */
const EXPORT_RULE: RateRule = { limit: 20, windowSeconds: 60 };

export interface ReportFile {
  name: string;
  content: NodeJS.ReadableStream;
}

function lastFinishedDay(now: Date, policy: AttendancePolicy): IsoDate {
  const today = isoDateInTimeZone(now, policy.timeZone);
  return clockTimeInTimeZone(now, policy.timeZone) >= policy.workEnd ? today : addDays(today, -1);
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly limiter: RateLimiter,
  ) {}

  async attendance(
    actor: AuthenticatedUser,
    { range, departmentId }: ReportQuery,
  ): Promise<AttendanceReport> {
    const now = this.clock.now();
    const policy = await loadAttendancePolicy(this.tenant.db);
    const to = isoDateInTimeZone(now, policy.timeZone);
    const period = {
      from: addDays(to, 1 - Number(range)),
      to,
      lastFinishedDay: lastFinishedDay(now, policy),
      calendar: policy.calendar,
    };
    const scope = peopleWhere(actor, 'attendance');
    const report = await loadAttendanceReport(this.tenant.db, period, departmentId, scope);
    if (!report) throw new ApiException('NOT_FOUND');
    return report;
  }

  async export(actor: AuthenticatedUser, query: ReportExportQuery): Promise<ReportFile> {
    const rate = await this.limiter.hit(`report-export:${actor.id}`, EXPORT_RULE);
    if (!rate.allowed) throw new ApiException('RATE_LIMITED', undefined, rate.retryAfterSeconds);
    const [report, company] = await Promise.all([
      this.attendance(actor, query),
      this.tenant.db.company.findFirstOrThrow({ select: { nameAr: true, nameEn: true } }),
    ]);
    const companyName = query.locale === 'ar' ? company.nameAr : company.nameEn;
    const document = toReportDocument(report, companyName, query.locale);
    const content =
      query.format === 'pdf' ? writeReportPdf(document) : await writeReportExcel(document);
    await this.audit(actor, query, report);
    return { name: `attendance-report-${report.from}-${report.to}.${query.format}`, content };
  }

  leaveBalances(
    actor: AuthenticatedUser,
    query: LeaveBalanceReportQuery,
  ): Promise<LeaveBalanceReport> {
    return loadLeaveBalanceReport(this.tenant.db, actor, query, this.clock.now());
  }

  async exportLeaveBalances(
    actor: AuthenticatedUser,
    query: LeaveBalanceReportExportQuery,
  ): Promise<ReportFile> {
    const rate = await this.limiter.hit(`report-export:${actor.id}`, EXPORT_RULE);
    if (!rate.allowed) throw new ApiException('RATE_LIMITED', undefined, rate.retryAfterSeconds);
    const report = await this.leaveBalances(actor, query);
    const content = await writeLeaveBalanceExcel(report, query.locale);
    await this.tenant.db.auditLog.create({
      data: {
        companyId: requireCompanyId(),
        actorId: actor.id,
        action: 'report.exported',
        entityType: 'report',
        entityId: `leave-balances:${String(report.year)}`,
        after: {
          format: 'xlsx',
          departmentId: query.departmentId ?? null,
          toSettleOnly: query.toSettleOnly,
          people: report.totals.people,
        },
      },
    });
    return { name: `leave-balances-${String(report.year)}.xlsx`, content };
  }

  private async audit(
    actor: AuthenticatedUser,
    query: ReportExportQuery,
    report: AttendanceReport,
  ): Promise<void> {
    await this.tenant.db.auditLog.create({
      data: {
        companyId: requireCompanyId(),
        actorId: actor.id,
        action: 'report.exported',
        entityType: 'report',
        entityId: `${report.from}:${report.to}`,
        after: { format: query.format, departmentId: query.departmentId ?? null },
      },
    });
  }
}
