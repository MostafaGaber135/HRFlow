// `pnpm db:refresh-demo`: rebuilds attendance, leave requests and their notifications for the Nile Tech employees
// so that they end today. Keeps users, passwords, roles, settings and anyone added by hand. Development only.
import { PrismaPg } from '@prisma/adapter-pg';
import { Clock } from '../src/common/clock.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import { ensureDemoPayroll } from '../src/demo/data/payroll-step.js';
import { TenantPrismaService } from '../src/tenancy/tenant-prisma.service.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { AttachmentStorage } from '../src/leave/attachment-storage.js';
import { findDemoCompany } from '../src/demo/data/demo-company.js';
import { refreshDemo } from '../src/demo/data/refresh-steps.js';
import { readSeedEnvironment, TRANSACTION_TIMEOUT_MILLISECONDS } from './seed/seed-environment.js';

async function main(): Promise<void> {
  const environment = readSeedEnvironment();
  const storage = new AttachmentStorage(environment);
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: environment.DATABASE_URL }),
  });
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const demo = await findDemoCompany(tx);
        if (!demo) throw new Error('The demo company is missing. Run `pnpm db:seed` first.');
        const refreshed = await refreshDemo(tx, demo, {
          now: new Date(),
          language: environment.SEED_CONTENT_LANGUAGE,
          saveFile: (companyId, content) => storage.save(companyId, content),
        });
        return { ...refreshed, demo };
      },
      { timeout: TRANSACTION_TIMEOUT_MILLISECONDS },
    );
    // The service classes only read from the client, as Nest would hand it to them.
    const tenant = new TenantPrismaService(prisma as unknown as PrismaService);
    await ensureDemoPayroll(result.demo, { tenant, clock: new Clock() });
    for (const key of result.replacedFiles) await storage.remove(key);
    console.warn(
      `Demo data now ends today: ${String(result.attendanceRows)} attendance rows and ${String(result.requests)} leave requests. Users, roles and settings were kept.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
