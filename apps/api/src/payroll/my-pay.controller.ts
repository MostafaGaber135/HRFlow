// /api/me/month and /api/me/payslips: everybody's own month and payslips; /api/payslips/:id also opens other people's
// for payroll.view. Open to every signed-in user because the services filter by the caller.
import { Readable } from 'node:stream';
import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import {
  employeeIdSchema,
  myMonthQuerySchema,
  payrollFileQuerySchema,
  type MyMonth,
  type MyMonthQuery,
  type MyPayslips,
  type PayrollFileQuery,
  type Payslip,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { MyMonthService } from './my-month.service.js';
import { PayslipsService } from './payslips.service.js';

const idPipe = new ZodValidationPipe(employeeIdSchema);

@Controller()
@AnyAuthenticated()
export class MyPayController {
  constructor(
    private readonly months: MyMonthService,
    private readonly payslips: PayslipsService,
  ) {}

  @Get('me/month')
  month(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(myMonthQuerySchema)) query: MyMonthQuery,
  ): Promise<MyMonth> {
    return this.months.read(actor, query);
  }

  @Get('me/payslips')
  mine(@CurrentUser() actor: AuthenticatedUser): Promise<MyPayslips> {
    return this.payslips.mine(actor);
  }

  @Get('payslips/:id')
  payslip(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<Payslip> {
    return this.payslips.read(actor, id);
  }

  @Get('payslips/:id/pdf')
  @Header('Cache-Control', 'private, no-store')
  async pdf(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Query(new ZodValidationPipe(payrollFileQuerySchema)) { locale }: PayrollFileQuery,
  ): Promise<StreamableFile> {
    const { name, content } = await this.payslips.pdf(actor, id, locale);
    return new StreamableFile(new Readable().wrap(content), {
      type: 'application/pdf',
      disposition: `attachment; filename="${name}"`,
    });
  }
}
