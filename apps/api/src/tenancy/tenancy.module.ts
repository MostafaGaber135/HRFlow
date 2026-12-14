// Global module exposing TenantPrismaService, the tenant-scoped database client for feature modules.
// Only the auth module may use the raw PrismaService (sign-in by email and sign-up cross tenants by design).
import { Global, Module } from '@nestjs/common';
import { TenantPrismaService } from './tenant-prisma.service.js';

@Global()
@Module({
  providers: [TenantPrismaService],
  exports: [TenantPrismaService],
})
export class TenancyModule {}
