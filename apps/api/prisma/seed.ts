// Development seed: recreates the Nile Tech Solutions demo tenant from the design, inside one transaction.
// Run `pnpm db:seed`. Needs SEED_DEFAULT_PASSWORD; SEED_CONTENT_LANGUAGE=en writes free text (reasons, comments) in English.
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { DEFAULT_WORKING_WEEKDAYS } from '@hrflow/shared';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { AttachmentStorage } from '../src/leave/attachment-storage.js';
import { DEMO_MORNING, createAttendance } from './seed/attendance-step.js';
import { createNotifications } from './seed/notification-step.js';
import { HOLIDAYS, LEAVE_REQUESTS, NOTIFICATIONS } from './seed/sample-data.js';
import { readSeedEnvironment, TRANSACTION_TIMEOUT_MILLISECONDS } from './seed/seed-environment.js';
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
  type SaveFile,
  type Transaction,
} from './seed/seed-steps.js';

const WORK_CALENDAR = {
  workingWeekdays: DEFAULT_WORKING_WEEKDAYS,
  holidays: HOLIDAYS.map((holiday) => holiday.date),
};

async function seedTenant(
  tx: Transaction,
  passwordHash: string,
  language: ContentLanguage,
  saveFile: SaveFile,
): Promise<{ attendanceRows: number; replacedFiles: string[] }> {
  await seedPermissionCatalogue(tx);
  const replacedFiles = await removeDemoCompany(tx);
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
    requests: LEAVE_REQUESTS,
    saveFile,
  });
  await createNotifications(tx, companyId, userIds, NOTIFICATIONS);
  const attendanceRows = await createAttendance(tx, companyId, userIds, {
    ...DEMO_MORNING,
    calendar: WORK_CALENDAR,
    requests: LEAVE_REQUESTS,
  });
  return { attendanceRows, replacedFiles };
}

async function main(): Promise<void> {
  const environment = readSeedEnvironment();
  const storage = new AttachmentStorage(environment);
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: environment.DATABASE_URL }),
  });
  try {
    // @node-rs/argon2 uses argon2id by default (verified: hashes start with $argon2id$).
    const passwordHash = await hash(environment.SEED_DEFAULT_PASSWORD);
    const { attendanceRows, replacedFiles } = await prisma.$transaction(
      (tx) =>
        seedTenant(tx, passwordHash, environment.SEED_CONTENT_LANGUAGE, (companyId, content) =>
          storage.save(companyId, content),
        ),
      { timeout: TRANSACTION_TIMEOUT_MILLISECONDS },
    );
    for (const key of replacedFiles) await storage.remove(key);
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
