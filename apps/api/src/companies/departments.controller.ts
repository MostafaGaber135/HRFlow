// /api/departments: the company's departments, for whoever manages the company (co.set): listed with their head
// counts in Company settings, added there or from an empty department list in the employee drawer, renamed, and
// deleted (people still in one only with ?unassign=true). The employee drawer's own list comes from its form options.
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  departmentDeleteQuerySchema,
  departmentInputSchema,
  type DepartmentInput,
  type DepartmentRow,
  type DepartmentSummary,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DepartmentsService } from './departments.service.js';

const ID = new ParseUUIDPipe();

@Controller('departments')
@RequirePermissions('co.set')
export class DepartmentsController {
  constructor(private readonly departments: DepartmentsService) {}

  @Get()
  list(): Promise<DepartmentRow[]> {
    return this.departments.list();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(departmentInputSchema)) input: DepartmentInput,
  ): Promise<DepartmentSummary> {
    return this.departments.create(actor, input);
  }

  @Patch(':id')
  rename(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ID) id: string,
    @Body(new ZodValidationPipe(departmentInputSchema)) input: DepartmentInput,
  ): Promise<DepartmentSummary> {
    return this.departments.rename(actor, id, input);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ID) id: string,
    @Query(new ZodValidationPipe(departmentDeleteQuerySchema)) query: { unassign: boolean },
  ): Promise<void> {
    await this.departments.remove(actor, id, query.unassign);
  }
}
