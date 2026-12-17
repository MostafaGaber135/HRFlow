// Companies: the settings screen and adding departments. Creating a company belongs to sign-up (company-provisioning.ts).
import { Module } from '@nestjs/common';
import { CompanySettingsController } from './company-settings.controller.js';
import { CompanySettingsService } from './company-settings.service.js';
import { DepartmentsController } from './departments.controller.js';

@Module({
  controllers: [CompanySettingsController, DepartmentsController],
  providers: [CompanySettingsService],
})
export class CompaniesModule {}
