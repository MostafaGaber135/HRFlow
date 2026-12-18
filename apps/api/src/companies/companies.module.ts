// Companies: the settings screen, its departments and its holiday calendar. Creating a company belongs to sign-up (company-provisioning.ts).
import { Module } from '@nestjs/common';
import { CompanySettingsController } from './company-settings.controller.js';
import { CompanySettingsService } from './company-settings.service.js';
import { DepartmentsController } from './departments.controller.js';
import { DepartmentsService } from './departments.service.js';
import { HolidaysController } from './holidays.controller.js';
import { HolidaysService } from './holidays.service.js';

@Module({
  controllers: [CompanySettingsController, DepartmentsController, HolidaysController],
  providers: [CompanySettingsService, DepartmentsService, HolidaysService],
})
export class CompaniesModule {}
