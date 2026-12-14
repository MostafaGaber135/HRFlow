// Development seed: recreates the Nile Tech Solutions demo tenant from the design, inside one transaction.
// Run `pnpm db:seed`. Needs SEED_DEFAULT_PASSWORD; SEED_CONTENT_LANGUAGE=en writes free text (reasons, comments) in English.
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { DEFAULT_WORKING_WEEKDAYS } from '@hrflow/shared';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { createAttendance } from './seed/attendance-step.js';
import { createNotifications } from './seed/notification-step.js';
import { HOLIDAYS } from './seed/sample-data.js';
import {
  createBalances,
  createCompany,
  createDepartments,
  createHolidays,
  createLeaveRequests,
  createLeaveTypes,
  createRoles,
  createUsers,
  removeDemoCompany,
  seedPermissionCatalogue,
  type ContentLanguage,
  type Transaction,
} from './seed/seed-steps.js';

const TRANSACTION_TIMEOUT_MILLISECONDS = 120_000;
const MINIMUM_SEED_PASSWORD_LENGTH = 12;

const seedEnvironmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url(),
  SEED_DEFAULT_PASSWORD: z.string().min(MINIMUM_SEED_PASSWORD_LENGTH),
  SEED_CONTENT_LANGUAGE: z.enum(['ar', 'en']).default('ar'),
});

const WORK_CALENDAR = {
  workingWeekdays: DEFAULT_WORKING_WEEKDAYS,
  holidays: HOLIDAYS.map((holiday) => holiday.date),
};

async function seedTenant(
  tx: Transaction,
  passwordHash: string,
  language: ContentLanguage,
): Promise<number> {
  await seedPermissionCatalogue(tx);
  await removeDemoCompany(tx);
  const companyId = await createCompany(tx);
  const departmentIds = await createDepartments(tx, companyId);
  const roleIds = await createRoles(tx, companyId);
  const leaveTypeIds = await createLeaveTypes(tx, companyId);
  await createHolidays(tx, companyId);
  const userIds = await createUsers(tx, { companyId, passwordHash, departmentIds, roleIds });
  await createBalances(tx, companyId, userIds, leaveTypeIds);
  await createLeaveRequests(tx, {
    companyId,
    userIds,
    leaveTypeIds,
    calendar: WORK_CALENDAR,
    language,
  });
  await createNotifications(tx, companyId, userIds);
  return createAttendance(tx, companyId, userIds, WORK_CALENDAR);
}

async function main(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  const environment = seedEnvironmentSchema.parse(process.env);
  if (environment.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data in production.');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: environment.DATABASE_URL }),
  });
  try {
    // @node-rs/argon2 uses argon2id by default (verified: hashes start with $argon2id$).
    const passwordHash = await hash(environment.SEED_DEFAULT_PASSWORD);
    const attendanceRows = await prisma.$transaction(
      (tx) => seedTenant(tx, passwordHash, environment.SEED_CONTENT_LANGUAGE),
      { timeout: TRANSACTION_TIMEOUT_MILLISECONDS },
    );
    console.warn(
      `Seeded Nile Tech Solutions: 13 users, 10 leave requests, ${String(attendanceRows)} attendance rows.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
