// `pnpm jobs:run <reminder | monthly-report | carry-over> [--at "2027-01-01 00:05"] [--again] [--email someone@…]`
// Development only: sends one background job through a real BullMQ queue for one company, twice, and prints what each
// run changed. The second run must change nothing. Uses its own queue, so a running API does not take the task.
import { NestFactory } from '@nestjs/core';
import { config as loadDotenv } from 'dotenv';
import { AppModule } from '../src/app.module.js';
import { Clock } from '../src/common/clock.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { JobsService } from '../src/jobs/jobs.service.js';
import { readOptions } from './job-options.js';
import { clearMarks, clearPreviousRun, describeChanges, takeSnapshot } from './job-changes.js';

const MANUAL_QUEUE_PREFIX = 'hrflow:manual';
const FIRST_RUN = 'First run';
const WHY_NOTHING =
  '  Already done for this period (add --again to repeat it), or the company has no data for it (pnpm db:refresh-demo).';

async function main(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  if (process.env.NODE_ENV === 'production')
    throw new Error('jobs:run is a development tool and refuses to run in production.');
  process.env.JOBS_ENABLED = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  app.enableShutdownHooks();
  try {
    const prisma = app.get(PrismaService);
    const options = await readOptions(prisma, process.argv.slice(2));
    const { job, companyId, companyName, at, again } = options;
    app.get(Clock).now = () => at;
    const jobs = app.get(JobsService);
    jobs.start(MANUAL_QUEUE_PREFIX);
    if (again) await clearPreviousRun(prisma, options);
    console.warn(`${job} for ${companyName}, as if it were ${at.toISOString()}`);
    for (const label of [FIRST_RUN, 'Second run']) {
      const before = await takeSnapshot(prisma, companyId);
      await jobs.runAndWait(job, companyId);
      const changes = describeChanges(before, await takeSnapshot(prisma, companyId));
      console.warn(`\n${label}: ${changes.length > 0 ? '' : 'nothing to do, nothing changed'}`);
      for (const change of changes) console.warn(`  ${change}`);
      if (changes.length === 0 && label === FIRST_RUN) console.warn(WHY_NOTHING);
    }
    // A rehearsal of a period that has not come yet must not stop the real run later.
    if (at > new Date()) await clearMarks(prisma, options);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
