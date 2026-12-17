// Companies: the settings screen and its departments. Creating a company belongs to sign-up (company-provisioning.ts).
import { Module } from '@nestjs/common';
import { CompanySettingsController } from './company-settings.controller.js';
import { CompanySettingsService } from './company-settings.service.js';
import { DepartmentsController } from './departments.controller.js';
import { DepartmentsService } from './departments.service.js';

@Module({
  controllers: [CompanySettingsController, DepartmentsController],
  providers: [CompanySettingsService, DepartmentsService],
})
export class CompaniesModule {}
