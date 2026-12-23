// The parts of the hourly demo reset that only the public demo needs: what visitors leave behind besides requests and
// attendance, and holidays that are still ahead when the sample ones have passed.
import {
  fixedOfficialHolidays,
  isoDateInTimeZone,
  DEFAULT_TIME_ZONE,
  yearOf,
} from '@hrflow/shared';
import type { DemoCompany } from './demo-company.js';
import { asDate, type Transaction } from './seed-steps.js';

/** Check-ins in the activity log, and sessions that are over. Visitors who are still here stay signed in. */
export async function forgetVisits(
  tx: Transaction,
  { companyId, userIds }: DemoCompany,
  now: Date,
): Promise<void> {
  const people = { in: [...userIds.values()] };
  await tx.auditLog.deleteMany({
    where: { companyId, actorId: people, entityType: 'attendance' },
  });
  await tx.refreshToken.deleteMany({
    where: {
      companyId,
      userId: people,
      OR: [{ expiresAt: { lte: now } }, { revokedAt: { not: null } }],
    },
  });
}

/** With no holiday left ahead, the fixed-date official ones of this year and the next are added. */
export async function ensureHolidaysAhead(
  tx: Transaction,
  companyId: string,
  now: Date,
): Promise<void> {
  const today = isoDateInTimeZone(now, DEFAULT_TIME_ZONE);
  const ahead = await tx.holiday.count({ where: { companyId, date: { gte: asDate(today) } } });
  if (ahead > 0) return;
  const year = yearOf(today);
  await tx.holiday.createMany({
    data: [...fixedOfficialHolidays(year), ...fixedOfficialHolidays(year + 1)]
      .filter((holiday) => holiday.date >= today)
      .map((holiday) => ({
        ...{ companyId, date: asDate(holiday.date), kind: 'official' as const },
        ...{ nameAr: holiday.nameAr, nameEn: holiday.nameEn },
      })),
    skipDuplicates: true,
  });
}
