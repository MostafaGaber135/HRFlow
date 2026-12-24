// /api/payroll: salaries, settings and monthly runs. Reading needs payroll.view, every change payroll.manage; both
// belong to the owner unless the owner opened them to the Company Admin role (docs/ROLES.md).
import { Readable } from 'node:stream';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  adjustmentInputSchema,
  approveRunSchema,
  createRunSchema,
  dayDecisionSchema,
  employeeIdSchema,
  leavingDateSchema,
  manualFieldsSchema,
  payItemEndSchema,
  payItemInputSchema,
  payrollFileQuerySchema,
  payrollSettingsSchema,
  salaryInputSchema,
  suggestionAnswerSchema,
  type AdjustmentInput,
  type ApproveRun,
  type CreateRun,
  type DayDecision,
  type LeavingDate,
  type ManualFields,
  type PayItemEnd,
  type PayItemInput,
  type PayrollFileQuery,
  type PayrollPerson,
  type PayrollPersonRow,
  type PayrollRun,
  type PayrollRunList,
  type PayrollSettings,
  type SalaryInput,
  type SuggestionAnswer,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PayrollPeopleService } from './payroll-people.service.js';
import { PayrollRunsService } from './payroll-runs.service.js';
import { PayslipsService } from './payslips.service.js';

const id = () => new ZodValidationPipe(employeeIdSchema);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@Controller('payroll')
export class PayrollController {
  constructor(
    private readonly runs: PayrollRunsService,
    private readonly people: PayrollPeopleService,
    private readonly payslips: PayslipsService,
  ) {}

  @Get('settings')
  @RequirePermissions('payroll.view')
  settings(): Promise<PayrollSettings> {
    return this.people.settings();
  }

  @Put('settings')
  @RequirePermissions('payroll.manage')
  updateSettings(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(payrollSettingsSchema)) input: PayrollSettings,
  ): Promise<PayrollSettings> {
    return this.people.updateSettings(actor, input);
  }

  @Get('people')
  @RequirePermissions('payroll.view')
  listPeople(): Promise<PayrollPersonRow[]> {
    return this.people.list();
  }

  @Get('people/:id')
  @RequirePermissions('payroll.view')
  person(@Param('id', id()) userId: string): Promise<PayrollPerson> {
    return this.people.read(userId);
  }

  @Post('people/:id/salaries')
  @RequirePermissions('payroll.manage')
  async addSalary(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) userId: string,
    @Body(new ZodValidationPipe(salaryInputSchema)) input: SalaryInput,
  ): Promise<PayrollPerson> {
    await this.people.addSalary(actor, userId, input);
    return this.people.read(userId);
  }

  @Delete('people/:id/salaries/:rowId')
  @RequirePermissions('payroll.manage')
  async removeSalary(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) userId: string,
    @Param('rowId', id()) rowId: string,
  ): Promise<PayrollPerson> {
    await this.people.removeSalary(actor, userId, rowId);
    return this.people.read(userId);
  }

  @Post('people/:id/items')
  @RequirePermissions('payroll.manage')
  async addItem(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) userId: string,
    @Body(new ZodValidationPipe(payItemInputSchema)) input: PayItemInput,
  ): Promise<PayrollPerson> {
    await this.people.addItem(actor, userId, input);
    return this.people.read(userId);
  }

  @Put('people/:id/items/:rowId/end')
  @RequirePermissions('payroll.manage')
  async endItem(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) userId: string,
    @Param('rowId', id()) rowId: string,
    @Body(new ZodValidationPipe(payItemEndSchema)) { endsOn }: PayItemEnd,
  ): Promise<PayrollPerson> {
    await this.people.endItem(actor, userId, rowId, endsOn);
    return this.people.read(userId);
  }

  @Delete('people/:id/items/:rowId')
  @RequirePermissions('payroll.manage')
  async removeItem(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) userId: string,
    @Param('rowId', id()) rowId: string,
  ): Promise<PayrollPerson> {
    await this.people.removeItem(actor, userId, rowId);
    return this.people.read(userId);
  }

  @Put('people/:id/leaving-date')
  @RequirePermissions('payroll.manage')
  async setLeavingDate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) userId: string,
    @Body(new ZodValidationPipe(leavingDateSchema)) input: LeavingDate,
  ): Promise<PayrollPerson> {
    await this.people.setLeavingDate(actor, userId, input);
    return this.people.read(userId);
  }

  @Get('runs')
  @RequirePermissions('payroll.view')
  listRuns(): Promise<PayrollRunList> {
    return this.runs.list();
  }

  @Post('runs')
  @RequirePermissions('payroll.manage')
  async createRun(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createRunSchema)) { month }: CreateRun,
  ): Promise<PayrollRun> {
    return this.runs.read(await this.runs.create(actor, month));
  }

  @Get('runs/:id')
  @RequirePermissions('payroll.view')
  run(@Param('id', id()) runId: string): Promise<PayrollRun> {
    return this.runs.read(runId);
  }

  @Delete('runs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('payroll.manage')
  discard(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
  ): Promise<void> {
    return this.runs.discard(actor, runId);
  }

  @Post('runs/:id/recalculate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payroll.manage')
  async recalculate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
  ): Promise<PayrollRun> {
    await this.runs.recalculate(actor, runId);
    return this.runs.read(runId);
  }

  @Post('runs/:id/review')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payroll.manage')
  async review(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
  ): Promise<PayrollRun> {
    await this.runs.review(actor, runId);
    return this.runs.read(runId);
  }

  @Post('runs/:id/reopen')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payroll.manage')
  async reopen(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
  ): Promise<PayrollRun> {
    await this.runs.reopen(actor, runId);
    return this.runs.read(runId);
  }

  @Post('runs/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payroll.manage')
  async approve(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Body(new ZodValidationPipe(approveRunSchema)) input: ApproveRun,
  ): Promise<PayrollRun> {
    await this.runs.approve(actor, runId, input);
    return this.runs.read(runId);
  }

  @Put('runs/:id/days')
  @RequirePermissions('payroll.manage')
  async decideDay(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Body(new ZodValidationPipe(dayDecisionSchema)) input: DayDecision,
  ): Promise<PayrollRun> {
    await this.runs.decideDay(actor, runId, input);
    return this.runs.read(runId);
  }

  @Put('runs/:id/manual')
  @RequirePermissions('payroll.manage')
  async setManual(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Body(new ZodValidationPipe(manualFieldsSchema)) input: ManualFields,
  ): Promise<PayrollRun> {
    await this.runs.setManual(actor, runId, input);
    return this.runs.read(runId);
  }

  @Post('runs/:id/adjustments')
  @RequirePermissions('payroll.manage')
  async addAdjustment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Body(new ZodValidationPipe(adjustmentInputSchema)) input: AdjustmentInput,
  ): Promise<PayrollRun> {
    await this.runs.addAdjustment(actor, runId, input);
    return this.runs.read(runId);
  }

  @Delete('runs/:id/adjustments/:rowId')
  @RequirePermissions('payroll.manage')
  async removeAdjustment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Param('rowId', id()) rowId: string,
  ): Promise<PayrollRun> {
    await this.runs.removeAdjustment(actor, runId, rowId);
    return this.runs.read(runId);
  }

  @Post('runs/:id/suggestions')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('payroll.manage')
  async answerSuggestion(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Body(new ZodValidationPipe(suggestionAnswerSchema)) input: SuggestionAnswer,
  ): Promise<PayrollRun> {
    await this.runs.answerSuggestion(actor, runId, input);
    return this.runs.read(runId);
  }

  @Get('runs/:id/export')
  @RequirePermissions('payroll.view')
  @Header('Cache-Control', 'private, no-store')
  async export(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', id()) runId: string,
    @Query(new ZodValidationPipe(payrollFileQuerySchema)) { locale }: PayrollFileQuery,
  ): Promise<StreamableFile> {
    const { name, content } = await this.payslips.excel(actor, runId, locale);
    return new StreamableFile(new Readable().wrap(content), {
      type: XLSX,
      disposition: `attachment; filename="${name}"`,
    });
  }
}
