// /api/roles: the roles & permissions matrix. Reading and saving both need 'pp.roles' (Company Admin by default);
// the server checks it on every call, whatever the web app shows.
import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  updateRolePermissionsSchema,
  type RoleSummary,
  type UpdateRolePermissions,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
@RequirePermissions('pp.roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser): Promise<RoleSummary[]> {
    return this.roles.list(user);
  }

  @Put('permissions')
  updatePermissions(
    @Body(new ZodValidationPipe(updateRolePermissionsSchema)) input: UpdateRolePermissions,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<RoleSummary[]> {
    return this.roles.updatePermissions(input, user);
  }
}
