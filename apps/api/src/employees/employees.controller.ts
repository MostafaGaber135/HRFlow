// /api/employees: the employees screen. Reading needs pp.view; adding, editing and (de)activating need pp.edit,
// and the service additionally refuses roles the caller could not hold themselves. The sensitive details used by the
// leave rules need pp.sens, to read as well as to change.
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  employeeIdSchema,
  employeeInputSchema,
  employeeListQuerySchema,
  employeeSensitiveSchema,
  ownershipTransferSchema,
  type EmployeeFormOptions,
  type EmployeeInput,
  type EmployeeList,
  type EmployeeListQuery,
  type EmployeeRow,
  type EmployeeSensitive,
  type OwnershipTransferInput,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import type { Request } from 'express';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { clientIpOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { EmployeeSensitiveService } from './employee-sensitive.service.js';
import { EmployeesService } from './employees.service.js';
import { OwnershipService } from './ownership.service.js';

const idPipe = new ZodValidationPipe(employeeIdSchema);
const inputPipe = new ZodValidationPipe(employeeInputSchema);

@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly sensitive: EmployeeSensitiveService,
    private readonly ownership: OwnershipService,
  ) {}

  @Get()
  @RequirePermissions('pp.view')
  list(
    @Query(new ZodValidationPipe(employeeListQuerySchema)) query: EmployeeListQuery,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EmployeeList> {
    return this.employees.list(query, actor);
  }

  @Get('form-options')
  @RequirePermissions('pp.view')
  formOptions(@CurrentUser() actor: AuthenticatedUser): Promise<EmployeeFormOptions> {
    return this.employees.formOptions(actor);
  }

  @Post()
  @RequirePermissions('pp.edit')
  create(
    @Body(inputPipe) input: EmployeeInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<EmployeeRow> {
    return this.employees.create(input, actor, clientIpOf(request));
  }

  @Patch(':id')
  @RequirePermissions('pp.edit')
  update(
    @Param('id', idPipe) id: string,
    @Body(inputPipe) input: EmployeeInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<EmployeeRow> {
    return this.employees.update(id, input, actor, clientIpOf(request));
  }

  /** Asks the employee by e-mail to choose a new password (an invite if they never chose one). */
  @Post(':id/password-link')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('pp.edit')
  sendPasswordLink(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    return this.employees.sendPasswordLink(id, actor, clientIpOf(request));
  }

  /** A new invite e-mail; the link in the previous one stops working. */
  @Post(':id/invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('pp.edit')
  resendInvite(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    return this.employees.resendInvite(id, actor, clientIpOf(request));
  }

  /** Removes someone who has not accepted their invite yet. */
  @Delete(':id/invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('pp.edit')
  cancelInvite(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.employees.cancelInvite(id, actor);
  }

  @Post(':id/deactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('pp.edit')
  deactivate(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EmployeeRow> {
    return this.employees.setActive(id, false, actor);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('pp.edit')
  activate(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EmployeeRow> {
    return this.employees.setActive(id, true, actor);
  }

  /** Only the owner, with their password and a mailed code (POST auth/step-up, action transfer_ownership). */
  @Post(':id/transfer-ownership')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('pp.edit')
  transferOwnership(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(ownershipTransferSchema)) { stepUp }: OwnershipTransferInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    return this.ownership.transfer(actor, id, stepUp, clientIpOf(request));
  }

  @Get(':id/sensitive')
  @RequirePermissions('pp.sens')
  readSensitive(@Param('id', idPipe) id: string): Promise<EmployeeSensitive> {
    return this.sensitive.read(id);
  }

  @Put(':id/sensitive')
  @RequirePermissions('pp.sens')
  updateSensitive(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(employeeSensitiveSchema)) input: EmployeeSensitive,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EmployeeSensitive> {
    return this.sensitive.update(actor, id, input);
  }
}
