// /api/reports/leave-balances: each employee's annual leave balance this leave year (rp.view, limited to the people
// the caller may see: leave-balance-report.ts) and the same as an Excel file (also rp.export).
import { Readable } from 'node:stream';
import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import {
  leaveBalanceReportExportQuerySchema,
  leaveBalanceReportQuerySchema,
  type LeaveBalanceReport,
  type LeaveBalanceReportExportQuery,
  type LeaveBalanceReportQuery,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ReportsService } from './reports.service.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('reports/leave-balances')
export class LeaveBalanceReportController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @RequirePermissions('rp.view')
  balances(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(leaveBalanceReportQuerySchema)) query: LeaveBalanceReportQuery,
  ): Promise<LeaveBalanceReport> {
    return this.reports.leaveBalances(actor, query);
  }

  @Get('export')
  @RequirePermissions('rp.view', 'rp.export')
  async export(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(leaveBalanceReportExportQuerySchema))
    query: LeaveBalanceReportExportQuery,
  ): Promise<StreamableFile> {
    const { name, content } = await this.reports.exportLeaveBalances(actor, query);
    return new StreamableFile(new Readable().wrap(content), {
      type: XLSX,
      disposition: `attachment; filename="${name}"`,
    });
  }
}
