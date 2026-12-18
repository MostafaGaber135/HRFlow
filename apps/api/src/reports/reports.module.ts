// Reports: the attendance report on screen and its PDF and Excel files, and the leave balances report.
import { Module } from '@nestjs/common';
import { LeaveBalanceReportController } from './leave-balance-report.controller.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  controllers: [ReportsController, LeaveBalanceReportController],
  providers: [ReportsService],
})
export class ReportsModule {}
