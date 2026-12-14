// Liveness endpoint used by Docker and CI: GET /api/health returns { status, database }.
// It reveals no versions or configuration, only whether the database answers.
import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';

export interface HealthReport {
  status: 'ok' | 'degraded';
  database: 'up' | 'down';
}

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<HealthReport> {
    const databaseIsUp = await this.pingDatabase();
    return { status: databaseIsUp ? 'ok' : 'degraded', database: databaseIsUp ? 'up' : 'down' };
  }

  private async pingDatabase(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
