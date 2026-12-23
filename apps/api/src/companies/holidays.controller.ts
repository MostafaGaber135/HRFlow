// /api/holidays: the company's holiday calendar. Everyone signed in reads it (the date pickers mark holidays, the
// dashboard lists the next ones); managing it belongs to whoever manages the company (co.set).
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  holidayConfirmSchema,
  holidayImportSchema,
  holidayInputSchema,
  holidayUpdateSchema,
  holidayYearQuerySchema,
  officialHolidaysInputSchema,
  type Holiday,
  type HolidayBatchResult,
  type HolidayImport,
  type HolidayList,
  type HolidayUpdate,
} from '@hrflow/shared';
import type { z } from 'zod';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { AnyAuthenticated, RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { HolidaysService } from './holidays.service.js';

const ID = new ParseUUIDPipe();

@Controller('holidays')
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  @Get()
  @AnyAuthenticated()
  list(
    @Query(new ZodValidationPipe(holidayYearQuerySchema)) query: { year: number },
  ): Promise<HolidayList> {
    return this.holidays.list(query.year);
  }

  @Get('upcoming')
  @AnyAuthenticated()
  upcoming(): Promise<Holiday[]> {
    return this.holidays.upcoming();
  }

  @Post()
  @RequirePermissions('co.set')
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(holidayInputSchema)) input: z.output<typeof holidayInputSchema>,
  ): Promise<Holiday[]> {
    return this.holidays.create(actor, input);
  }

  @Post('official')
  @RequirePermissions('co.set')
  addOfficial(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(officialHolidaysInputSchema)) input: { year: number },
  ): Promise<HolidayBatchResult> {
    return this.holidays.addOfficial(actor, input.year);
  }

  @Post('import')
  @RequirePermissions('co.set')
  importRows(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(holidayImportSchema)) input: HolidayImport,
  ): Promise<HolidayBatchResult> {
    return this.holidays.importRows(actor, input);
  }

  @Put(':id')
  @RequirePermissions('co.set')
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ID) id: string,
    @Body(new ZodValidationPipe(holidayUpdateSchema)) input: HolidayUpdate,
    @Query(new ZodValidationPipe(holidayConfirmSchema)) { confirm }: { confirm: boolean },
  ): Promise<Holiday> {
    return this.holidays.update(actor, id, input, confirm);
  }

  @Delete(':id')
  @RequirePermissions('co.set')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ID) id: string,
    @Query(new ZodValidationPipe(holidayConfirmSchema)) { confirm }: { confirm: boolean },
  ): Promise<void> {
    await this.holidays.remove(actor, id, confirm);
  }
}
