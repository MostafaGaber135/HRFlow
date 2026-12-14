// Root module: wires configuration, database, tenancy, security and feature modules together.
// Add each new feature module (attendance, leave ...) to `imports`; every route is authenticated by default.
import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { ClockModule } from './common/clock.module.js';
import { LeaveModule } from './leave/leave.module.js';
import { EmployeesModule } from './employees/employees.module.js';
import { RolesModule } from './roles/roles.module.js';
import { SecurityModule } from './security/security.module.js';
import { RequestContextMiddleware } from './tenancy/request-context.middleware.js';
import { TenancyModule } from './tenancy/tenancy.module.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    TenancyModule,
    SecurityModule,
    AuthModule,
    RolesModule,
    EmployeesModule,
    ClockModule,
    AttendanceModule,
    LeaveModule,
  ],
  controllers: [HealthController, NotificationsController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*path');
  }
}
