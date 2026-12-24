// Root module: wires configuration, database, tenancy, security and feature modules together.
// Add each new feature module (attendance, leave ...) to `imports`; every route is authenticated by default.
import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { DemoAccessModule } from './demo/demo-access.module.js';
import { DemoModule } from './demo/demo.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { PayrollModule } from './payroll/payroll.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { CompaniesModule } from './companies/companies.module.js';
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
    DemoModule,
    AuthModule,
    AccountsModule,
    RolesModule,
    EmployeesModule,
    ClockModule,
    AttendanceModule,
    LeaveModule,
    NotificationsModule,
    ReportsModule,
    PayrollModule,
    ProfileModule,
    CompaniesModule,
    AuditModule,
    DemoAccessModule,
    JobsModule,
  ],
  controllers: [HealthController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*path');
  }
}
