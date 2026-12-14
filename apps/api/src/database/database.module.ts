// Global module exposing PrismaService to every feature module.
// Import once in AppModule; features inject PrismaService (or, from Phase 2, the tenant client).
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
