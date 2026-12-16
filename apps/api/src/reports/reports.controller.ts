// /api/reports/attendance: the company report (rp.view) and its PDF or Excel file (rp.view and rp.export).
import { Readable } from 'node:stream';
import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import {
  reportExportQuerySchema,
  reportQuerySchema,
  type AttendanceReport,
  type ReportExportQuery,
  type ReportFormat,
  type ReportQuery,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ReportsService } from './reports.service.js';

const MIME_TYPES: Record<ReportFormat, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

@Controller('reports/attendance')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @RequirePermissions('rp.view')
  attendance(
    @Query(new ZodValidationPipe(reportQuerySchema)) query: ReportQuery,
  ): Promise<AttendanceReport> {
    return this.reports.attendance(query);
  }

  @Get('export')
  @RequirePermissions('rp.view', 'rp.export')
  async export(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(reportExportQuerySchema)) query: ReportExportQuery,
  ): Promise<StreamableFile> {
    const { name, content } = await this.reports.export(actor, query);
    return new StreamableFile(new Readable().wrap(content), {
      type: MIME_TYPES[query.format],
      disposition: `attachment; filename="${name}"`,
    });
  }
}
