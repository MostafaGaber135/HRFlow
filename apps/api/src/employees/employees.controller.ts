// /api/employees: the employees screen. Reading needs pp.view; adding, editing and (de)activating need pp.edit,
// and the service additionally refuses roles the caller could not hold themselves.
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
  Query,
} from '@nestjs/common';
import {
  employeeIdSchema,
  employeeInputSchema,
  employeeListQuerySchema,
  type EmployeeFormOptions,
  type EmployeeInput,
  type EmployeeList,
  type EmployeeListQuery,
  type EmployeeRow,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { EmployeesService } from './employees.service.js';

const idPipe = new ZodValidationPipe(employeeIdSchema);
const inputPipe = new ZodValidationPipe(employeeInputSchema);

@Controller('employees')
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  @RequirePermissions('pp.view')
  list(
    @Query(new ZodValidationPipe(employeeListQuerySchema)) query: EmployeeListQuery,
  ): Promise<EmployeeList> {
    return this.employees.list(query);
  }

  @Get('form-options')
  @RequirePermissions('pp.view')
  formOptions(): Promise<EmployeeFormOptions> {
    return this.employees.formOptions();
  }

  @Post()
  @RequirePermissions('pp.edit')
  create(
    @Body(inputPipe) input: EmployeeInput,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EmployeeRow> {
    return this.employees.create(input, actor);
  }

  @Patch(':id')
  @RequirePermissions('pp.edit')
  update(
    @Param('id', idPipe) id: string,
    @Body(inputPipe) input: EmployeeInput,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EmployeeRow> {
    return this.employees.update(id, input, actor);
  }

  /** Asks the employee by e-mail to choose a new password (an invite if they never chose one). */
  @Post(':id/password-link')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('pp.edit')
  sendPasswordLink(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.employees.sendPasswordLink(id, actor);
  }

  /** A new invite e-mail; the link in the previous one stops working. */
  @Post(':id/invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('pp.edit')
  resendInvite(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    return this.employees.resendInvite(id, actor);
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
}
