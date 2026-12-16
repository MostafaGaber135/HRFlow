// /api/company/settings: open to whoever manages the company (co.set) or the leave policies (lv.pol); the service
// then limits each of the two parts to its own permission.
import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  updateCompanySettingsSchema,
  type CompanySettings,
  type UpdateCompanySettings,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequireAnyPermission } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CompanySettingsService } from './company-settings.service.js';

@Controller('company/settings')
@RequireAnyPermission('co.set', 'lv.pol')
export class CompanySettingsController {
  constructor(private readonly settings: CompanySettingsService) {}

  @Get()
  read(@CurrentUser() actor: AuthenticatedUser): Promise<CompanySettings> {
    return this.settings.read(actor);
  }

  @Put()
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateCompanySettingsSchema)) input: UpdateCompanySettings,
  ): Promise<CompanySettings> {
    return this.settings.update(actor, input);
  }
}
