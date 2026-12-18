// A company's attendance rules as one object: time zone, working hours and days, grace period, holidays and
// the office geofence. Read through the tenant client, so it is always the caller's company. Holidays are the
// company's own plus the official ones (official-holidays.ts).
import type { OfficeZone, WorkCalendar } from '@hrflow/shared';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { loadOfficialHolidays } from './official-holidays.js';

export interface AttendancePolicy {
  timeZone: string;
  workStart: string;
  workEnd: string;
  gracePeriodMinutes: number;
  calendar: WorkCalendar;
  office: OfficeZone | null;
}

export async function loadAttendancePolicy(db: TenantTransaction): Promise<AttendancePolicy> {
  const [company, official] = await Promise.all([loadCompany(db), loadOfficialHolidays(db)]);
  const office =
    company.officeLatitude && company.officeLongitude
      ? {
          latitude: company.officeLatitude.toNumber(),
          longitude: company.officeLongitude.toNumber(),
          radiusMeters: company.geofenceRadiusMeters,
        }
      : null;
  const own = company.holidays.map((holiday) => holiday.date.toISOString().slice(0, 10));
  return {
    timeZone: company.timeZone,
    workStart: company.workStart,
    workEnd: company.workEnd,
    gracePeriodMinutes: company.gracePeriodMinutes,
    calendar: {
      workingWeekdays: company.workingWeekdays,
      holidays: [...new Set([...own, ...official])].sort(),
    },
    office,
  };
}

function loadCompany(db: TenantTransaction) {
  return db.company.findFirstOrThrow({
    select: {
      timeZone: true,
      workStart: true,
      workEnd: true,
      gracePeriodMinutes: true,
      workingWeekdays: true,
      officeLatitude: true,
      officeLongitude: true,
      geofenceRadiusMeters: true,
      holidays: { select: { date: true } },
    },
  });
}
