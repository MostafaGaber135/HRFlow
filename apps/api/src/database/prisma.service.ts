// Single Prisma client for the API process, using the pg driver adapter required by Prisma 7.
// Inject PrismaService; Phase 2 wraps it in a tenant-scoped client so queries are always filtered.
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { describeConnectionError } from '../common/connection-error.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PrismaClient } from '../generated/prisma/client.js';

const IDLE_ON_VERCEL_MILLISECONDS = 5_000;

/** Vercel freezes a process between visits, so there idle connections are closed first; frozen, they would go stale. */
function adapterFor({ DATABASE_URL, VERCEL_ENV }: Environment): PrismaPg {
  if (!VERCEL_ENV) return new PrismaPg({ connectionString: DATABASE_URL });
  const pool = new Pool({
    connectionString: DATABASE_URL,
    idleTimeoutMillis: IDLE_ON_VERCEL_MILLISECONDS,
  });
  const logger = new Logger('Database');
  pool.on('error', (error) => {
    logger.warn(`An idle connection ended: ${describeConnectionError(error)}`);
  });
  attachDatabasePool(pool);
  return new PrismaPg(pool, { disposeExternalPool: true });
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(ENVIRONMENT) environment: Environment) {
    super({ adapter: adapterFor(environment) });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
