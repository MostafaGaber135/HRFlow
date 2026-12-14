// Attendance: check-in/out, the monthly calendar and the team table.
import { Module } from '@nestjs/common';
import { AttendanceHistoryService } from './attendance-history.service.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';

@Module({
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceHistoryService],
})
export class AttendanceModule {}
