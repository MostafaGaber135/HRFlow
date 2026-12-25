// The way into the public demo and its reset, hourly or by the host's timer. Both do nothing while DEMO_MODE is off.
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LeaveModule } from '../leave/leave.module.js';
import { DemoController } from './demo.controller.js';
import { DemoPreparationService } from './demo-preparation.service.js';
import { DemoResetService } from './demo-reset.service.js';
import { DemoSignInService } from './demo-sign-in.service.js';

@Module({
  imports: [AuthModule, LeaveModule],
  controllers: [DemoController],
  providers: [DemoSignInService, DemoResetService, DemoPreparationService],
  exports: [DemoPreparationService],
})
export class DemoAccessModule {}
