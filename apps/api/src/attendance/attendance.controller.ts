// /api/attendance: your own day (att.self) and your team's day (att.team). Check-in sends only a location;
// the time, the day and the late/present decision are the server's.
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req } from '@nestjs/common';
import {
  checkInInputSchema,
  checkOutInputSchema,
  monthAttendanceQuerySchema,
  teamAttendanceQuerySchema,
  type AttendanceSummary,
  type CheckInInput,
  type CheckOutInput,
  type MonthAttendance,
  type TeamAttendance,
  type TodayAttendance,
} from '@hrflow/shared';
import type { Request } from 'express';
import type { z } from 'zod';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AllowedInDemo } from '../demo/demo-write.guard.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import { AttendanceHistoryService } from './attendance-history.service.js';
import { AttendanceService, type RequestOrigin } from './attendance.service.js';

function originOf(request: Request): RequestOrigin {
  // A demo visitor's address is never written down: other visitors can read the activity log.
  return { ip: isDemoRequest() ? null : (request.ip ?? 'unknown') };
}

@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly history: AttendanceHistoryService,
  ) {}

  @Get('today')
  @RequirePermissions('att.self')
  today(@CurrentUser() actor: AuthenticatedUser): Promise<TodayAttendance> {
    return this.attendance.today(actor);
  }

  @AllowedInDemo()
  @Post('check-in')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('att.self')
  checkIn(
    @Body(new ZodValidationPipe(checkInInputSchema)) input: CheckInInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<TodayAttendance> {
    return this.attendance.checkIn(actor, input, originOf(request));
  }

  @AllowedInDemo()
  @Post('check-out')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('att.self')
  checkOut(
    @Body(new ZodValidationPipe(checkOutInputSchema)) input: CheckOutInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<TodayAttendance> {
    return this.attendance.checkOut(actor, input, originOf(request));
  }

  @Get('month')
  @RequirePermissions('att.self')
  month(
    @Query(new ZodValidationPipe(monthAttendanceQuerySchema))
    query: z.infer<typeof monthAttendanceQuerySchema>,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<MonthAttendance> {
    return this.history.month(actor, query.month);
  }

  @Get('summary')
  @RequirePermissions('att.team')
  summary(@CurrentUser() actor: AuthenticatedUser): Promise<AttendanceSummary> {
    return this.history.summary(actor);
  }

  @Get('team')
  @RequirePermissions('att.team')
  team(
    @Query(new ZodValidationPipe(teamAttendanceQuerySchema))
    query: z.output<typeof teamAttendanceQuerySchema>,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeamAttendance> {
    return this.history.team(actor, query);
  }
}
