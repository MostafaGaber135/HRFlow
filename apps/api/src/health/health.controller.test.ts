import { describe, expect, it } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { HealthController } from './health.controller.js';

function controllerWithDatabase(answers: boolean): HealthController {
  const prisma = {
    $queryRaw: () => (answers ? Promise.resolve([1]) : Promise.reject(new Error('down'))),
  } as unknown as PrismaService;
  return new HealthController(prisma);
}

describe('HealthController', () => {
  it('reports ok when the database answers', async () => {
    await expect(controllerWithDatabase(true).check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('reports degraded without leaking the error when the database is down', async () => {
    await expect(controllerWithDatabase(false).check()).resolves.toEqual({
      status: 'degraded',
      database: 'down',
    });
  });
});
