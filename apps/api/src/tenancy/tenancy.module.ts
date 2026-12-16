// Global module exposing TenantPrismaService, the tenant-scoped database client for feature modules.
// Only the auth module (sign-in by email, sign-up) and the job queue (which lists the companies to work for) may
// use the raw PrismaService: both cross tenants by design.
import { Global, Module } from '@nestjs/common';
import { TenantPrismaService } from './tenant-prisma.service.js';

@Global()
@Module({
  providers: [TenantPrismaService],
  exports: [TenantPrismaService],
})
export class TenancyModule {}
