// Puts the demo company's data back every hour, ending today, and creates the company the first time. One transaction
// under a lock: visitors see the old data or the new, never half of it. Every statement names the demo company or its
// 13 accounts, so other companies are never touched (demo.integration.test.ts proves it).
import { Injectable, Logger, type OnApplicationBootstrap, Inject } from '@nestjs/common';
import { PasswordHasher } from '../auth/password-hasher.js';
import { newOpaqueToken } from '../auth/token-hash.js';
import { Clock } from '../common/clock.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PrismaService } from '../database/prisma.service.js';
import { AttachmentStorage } from '../leave/attachment-storage.js';
import { createDemoCompany, findDemoCompany, type DemoCompany } from './data/demo-company.js';
import { ensureHolidaysAhead, forgetVisits } from './data/visit-steps.js';
import { ensureDemoPayroll } from './data/payroll-step.js';
import { refreshDemo } from './data/refresh-steps.js';
import { writeJobTitles, type Transaction } from './data/seed-steps.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { DemoPolicy } from './demo-policy.js';

const TIMEOUT_MILLISECONDS = 120_000;
/** Any number of our own: two servers starting together must not both create the company. */
const LOCK_KEY = 14_122_026;

@Injectable()
export class DemoResetService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoResetService.name);

  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly demo: DemoPolicy,
    private readonly prisma: PrismaService,
    private readonly storage: AttachmentStorage,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
    private readonly tenant: TenantPrismaService,
  ) {}

  /** Fresh data from the first visitor on; later resets come from the hourly job. */
  async onApplicationBootstrap(): Promise<void> {
    if (!this.demo.isOn || !this.environment.JOBS_ENABLED) return;
    try {
      await this.reset();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`The demo data could not be prepared: ${reason}`);
    }
  }

  /** Returns the demo company's id. */
  async reset(): Promise<string> {
    const demo = await this.refresh();
    await this.payroll(demo);
    return demo.companyId;
  }

  private async refresh(): Promise<DemoCompany> {
    const saved: string[] = [];
    const saveFile = async (companyId: string, content: Buffer) => {
      const key = await this.storage.save(companyId, content);
      saved.push(key);
      return key;
    };
    try {
      const { demo, replacedFiles } = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
          const demo = (await findDemoCompany(tx, this.demo.domain)) ?? (await this.create(tx));
          // Every write of a visitor touches this row too, so it waits until the data is back.
          await tx.$executeRaw`SELECT 1 FROM "Company" WHERE "id" = ${demo.companyId}::uuid FOR UPDATE`;
          const now = this.clock.now();
          await forgetVisits(tx, demo, now);
          await writeJobTitles(tx, demo.userIds, 'ar');
          await ensureHolidaysAhead(tx, demo.companyId, now);
          const refreshed = await refreshDemo(tx, demo, { now, language: 'ar', saveFile });
          return { demo, replacedFiles: refreshed.replacedFiles };
        },
        { timeout: TIMEOUT_MILLISECONDS, maxWait: TIMEOUT_MILLISECONDS },
      );
      for (const key of replacedFiles) await this.storage.remove(key);
      return demo;
    } catch (error) {
      // Nothing was saved in the database, so the new files belong to nobody.
      for (const key of saved) await this.storage.remove(key);
      throw error;
    }
  }

  /** Beside the reset, under its lock: approved months stay, and a month that ended since gets its own. */
  private async payroll(demo: DemoCompany): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
        await ensureDemoPayroll(demo, { tenant: this.tenant, clock: this.clock });
      },
      { timeout: TIMEOUT_MILLISECONDS, maxWait: TIMEOUT_MILLISECONDS },
    );
  }

  /** With a password nobody knows: the way in is the demo sign-in. */
  private async create(tx: Transaction): Promise<DemoCompany> {
    const passwordHash = await this.hasher.hash(newOpaqueToken());
    return createDemoCompany(tx, { passwordHash, domain: this.demo.domain });
  }
}
