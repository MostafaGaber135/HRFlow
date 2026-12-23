// A company's attendance rules as one object: time zone, working hours and days, grace period, holidays and
// the office geofence. Read through the tenant client, so it is always the caller's company. Holidays are the
// company's calendar (Company settings): the official holidays it added and its own.
import {
  holidayDates,
  isoDateInTimeZone,
  type IsoDate,
  type OfficeZone,
  type WorkCalendar,
} from '@hrflow/shared';
import { isDemoRequest } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

export interface AttendancePolicy {
  timeZone: string;
  workStart: string;
  workEnd: string;
  gracePeriodMinutes: number;
  calendar: WorkCalendar;
  /** null when the office is not placed or its restriction is off, and in the public demo: people check in from anywhere. */
  office: OfficeZone | null;
  /** The day the company joined HRFlow, in its time zone. */
  companyCreatedOn: IsoDate;
}

export async function loadAttendancePolicy(db: TenantTransaction): Promise<AttendancePolicy> {
  const company = await loadCompany(db);
  // Demo visitors check in from anywhere, so the page never asks for their location and none is stored.
  const office =
    !isDemoRequest() &&
    company.officeRestricted &&
    company.officeLatitude &&
    company.officeLongitude
      ? {
          latitude: company.officeLatitude.toNumber(),
          longitude: company.officeLongitude.toNumber(),
          radiusMeters: company.geofenceRadiusMeters,
        }
      : null;
  return {
    timeZone: company.timeZone,
    workStart: company.workStart,
    workEnd: company.workEnd,
    gracePeriodMinutes: company.gracePeriodMinutes,
    calendar: {
      workingWeekdays: company.workingWeekdays,
      holidays: holidayDates(
        company.holidays.map((holiday) => ({ date: holiday.date.toISOString().slice(0, 10) })),
      ),
    },
    office,
    companyCreatedOn: isoDateInTimeZone(company.createdAt, company.timeZone),
  };
}

function loadCompany(db: TenantTransaction) {
  return db.company.findFirstOrThrow({
    select: {
      createdAt: true,
      timeZone: true,
      workStart: true,
      workEnd: true,
      gracePeriodMinutes: true,
      workingWeekdays: true,
      officeLatitude: true,
      officeLongitude: true,
      geofenceRadiusMeters: true,
      officeRestricted: true,
      holidays: { select: { date: true } },
    },
  });
}
