// Payroll: salaries, monthly runs, payslips and "My month".
import { Module } from '@nestjs/common';
import { MyMonthService } from './my-month.service.js';
import { MyPayController } from './my-pay.controller.js';
import { PayrollPeopleService } from './payroll-people.service.js';
import { PayrollRunsService } from './payroll-runs.service.js';
import { PayrollController } from './payroll.controller.js';
import { PayslipsService } from './payslips.service.js';

@Module({
  controllers: [PayrollController, MyPayController],
  providers: [PayrollRunsService, PayrollPeopleService, PayslipsService, MyMonthService],
  exports: [PayrollRunsService],
})
export class PayrollModule {}
