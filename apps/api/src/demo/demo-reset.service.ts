// Puts the demo company's data back, ending today, and creates the company the first time. Everything, payroll too, is
// one transaction: visitors use the old data until the new is complete, and a failure leaves the old data as it was.
// Every statement names the demo company or its 13 accounts, so other companies are never touched.
import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '../auth/password-hasher.js';
import { newOpaqueToken } from '../auth/token-hash.js';
import { Clock } from '../common/clock.js';
import { PrismaService } from '../database/prisma.service.js';
import { AttachmentStorage } from '../leave/attachment-storage.js';
import { createDemoCompany, findDemoCompany, type DemoCompany } from './data/demo-company.js';
import { ensureHolidaysAhead, forgetVisits } from './data/visit-steps.js';
import { ensureDemoPayroll } from './data/payroll-step.js';
import { refreshDemo } from './data/refresh-steps.js';
import { writeJobTitles, type Transaction } from './data/seed-steps.js';
import { tenantInside } from '../tenancy/tenant-inside.js';
import { DEMO_DATA_LOCK, DemoPolicy } from './demo-policy.js';

/** Creating the company takes minutes on the smallest free server. */
const TIMEOUT_MILLISECONDS = 10 * 60_000;

@Injectable()
export class DemoResetService {
  constructor(
    private readonly demo: DemoPolicy,
    private readonly prisma: PrismaService,
    private readonly storage: AttachmentStorage,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
  ) {}

  /**
   * Returns the demo company's id. Two at the same moment, on any servers, run one after the other. With
   * `onlyIfMissing` the second finds the first one's company and leaves it alone.
   */
  async reset({ onlyIfMissing = false } = {}): Promise<string> {
    const saved: string[] = [];
    const saveFile = async (companyId: string, content: Buffer) => {
      const key = await this.storage.save(companyId, content);
      saved.push(key);
      return key;
    };
    try {
      const { demo, replacedFiles } = await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${DEMO_DATA_LOCK})`;
          const existing = await findDemoCompany(tx, this.demo.domain);
          if (existing && onlyIfMissing) return { demo: existing, replacedFiles: [] };
          const demo = existing ?? (await this.create(tx));
          // Settings wait until the data is back. Signing in only refers to the company, so it does not wait; what a
          // visitor may change waits in DemoWriteGuard.
          await tx.$executeRaw`SELECT 1 FROM "Company" WHERE "id" = ${demo.companyId}::uuid FOR NO KEY UPDATE`;
          const now = this.clock.now();
          await forgetVisits(tx, demo, now);
          await writeJobTitles(tx, demo.userIds, 'ar');
          await ensureHolidaysAhead(tx, demo.companyId, now);
          const refreshed = await refreshDemo(tx, demo, { now, language: 'ar', saveFile });
          await ensureDemoPayroll(demo, { tenant: tenantInside(tx), clock: this.clock });
          return { demo, replacedFiles: refreshed.replacedFiles };
        },
        { timeout: TIMEOUT_MILLISECONDS, maxWait: TIMEOUT_MILLISECONDS },
      );
      for (const key of replacedFiles) await this.storage.remove(key);
      return demo.companyId;
    } catch (error) {
      // Nothing was saved in the database, so the new files belong to nobody.
      for (const key of saved) await this.storage.remove(key);
      throw error;
    }
  }

  /** With a password nobody knows: the way in is the demo sign-in. */
  private async create(tx: Transaction): Promise<DemoCompany> {
    const passwordHash = await this.hasher.hash(newOpaqueToken());
    return createDemoCompany(tx, { passwordHash, domain: this.demo.domain });
  }
}
