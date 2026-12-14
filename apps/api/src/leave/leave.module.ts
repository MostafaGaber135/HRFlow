// Leave: the home screen's balances and recent requests.
import { Module } from '@nestjs/common';
import { LeaveOverviewService } from './leave-overview.service.js';
import { LeaveController } from './leave.controller.js';

@Module({ controllers: [LeaveController], providers: [LeaveOverviewService] })
export class LeaveModule {}
