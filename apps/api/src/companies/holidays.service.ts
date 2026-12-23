// The company's holiday calendar (Company settings): list by year, add (one day or a few in a row), edit, delete,
// add the fixed-date official holidays of a year, and import rows from a CSV the browser has already parsed. A date
// holds at most one holiday; days already in the calendar are skipped by the batch actions and refused by the
// others. Every change is audited and counts the leave and flags the attendance over its dates again
// (leave-recalculation.ts, attendance-reflag.ts); editing or
// deleting a holiday inside approved leave is refused until the admin confirms, knowing how many people it touches.
import { Injectable } from '@nestjs/common';
import {
  UPCOMING_HOLIDAYS_LIMIT,
  fixedOfficialHolidays,
  holidayInputSchema,
  isoDateInTimeZone,
  listDatesInRange,
  type Holiday,
  type HolidayBatchResult,
  type HolidayImport,
  type HolidayKind,
  type HolidayList,
  type HolidayRow,
  type HolidayUpdate,
  type IsoDate,
} from '@hrflow/shared';
import type { z } from 'zod';
import { reflagAttendance } from '../attendance/attendance-reflag.js';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { recalculateForDates } from '../leave/leave-recalculation.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';

const ENTITY = 'holiday';
const HOLIDAY_SELECT = { id: true, date: true, nameAr: true, nameEn: true, kind: true } as const;

interface StoredHoliday {
  id: string;
  date: Date;
  nameAr: string;
  nameEn: string;
  kind: HolidayKind;
}

const toHoliday = (row: StoredHoliday): Holiday => ({
  id: row.id,
  date: toIsoDate(row.date),
  name: { ar: row.nameAr, en: row.nameEn },
  kind: row.kind,
});

/** What is stored: an empty English name takes the Arabic one. */
const namesOf = (input: { nameAr: string; nameEn: string }) => ({
  nameAr: input.nameAr,
  nameEn: input.nameEn || input.nameAr,
});

const yearRange = (year: number) => ({
  gte: asDbDate(`${String(year)}-01-01`),
  lte: asDbDate(`${String(year)}-12-31`),
});

type NewHoliday = z.output<typeof holidayInputSchema>;

@Injectable()
export class HolidaysService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async list(year: number): Promise<HolidayList> {
    const rows = await this.tenant.db.holiday.findMany({
      where: { date: yearRange(year) },
      orderBy: { date: 'asc' },
      select: HOLIDAY_SELECT,
    });
    return { year, items: rows.map(toHoliday) };
  }

  /** The next holidays from today on, in the company's time zone. */
  async upcoming(): Promise<Holiday[]> {
    const company = await this.tenant.db.company.findFirstOrThrow({ select: { timeZone: true } });
    const today = isoDateInTimeZone(this.clock.now(), company.timeZone);
    const rows = await this.tenant.db.holiday.findMany({
      where: { date: { gte: asDbDate(today) } },
      orderBy: { date: 'asc' },
      take: UPCOMING_HOLIDAYS_LIMIT,
      select: HOLIDAY_SELECT,
    });
    return rows.map(toHoliday);
  }

  async create(actor: AuthenticatedUser, input: NewHoliday): Promise<Holiday[]> {
    const dates = listDatesInRange(input.from, input.to ?? input.from);
    const names = namesOf(input);
    return this.inTransaction(async (tx) => {
      const taken = await tx.holiday.findFirst({
        where: { date: { in: dates.map(asDbDate) } },
        select: { id: true },
      });
      if (taken) throw new ApiException('HOLIDAY_EXISTS');
      const created: Holiday[] = [];
      for (const date of dates) {
        const row = await tx.holiday.create({
          data: { companyId: actor.companyId, date: asDbDate(date), kind: input.kind, ...names },
          select: HOLIDAY_SELECT,
        });
        created.push(toHoliday(row));
      }
      await this.audit(tx, actor, created[0]?.id ?? input.from, 'holiday.added', {
        after: { dates, kind: input.kind, ...names },
      });
      await this.recalculate(tx, actor, dates);
      return created;
    });
  }

  async update(
    actor: AuthenticatedUser,
    id: string,
    input: HolidayUpdate,
    confirmed: boolean,
  ): Promise<Holiday> {
    const data = { date: asDbDate(input.date), kind: input.kind, ...namesOf(input) };
    return this.inTransaction(async (tx) => {
      const before = await this.find(tx, id);
      const row = await tx.holiday.update({ where: { id }, data, select: HOLIDAY_SELECT });
      await this.audit(tx, actor, id, 'holiday.updated', {
        before: toHoliday(before),
        after: toHoliday(row),
      });
      const from = toIsoDate(before.date);
      if (from !== input.date)
        await this.recalculateConfirmed(tx, actor, [from, input.date], confirmed);
      return toHoliday(row);
    });
  }

  async remove(actor: AuthenticatedUser, id: string, confirmed: boolean): Promise<void> {
    await this.inTransaction(async (tx) => {
      const before = await this.find(tx, id);
      await tx.holiday.delete({ where: { id } });
      await this.audit(tx, actor, id, 'holiday.deleted', { before: toHoliday(before) });
      await this.recalculateConfirmed(tx, actor, [toIsoDate(before.date)], confirmed);
    });
  }

  /** The year's fixed-date official holidays (Art. 129); the moveable ones are entered by hand. */
  addOfficial(actor: AuthenticatedUser, year: number): Promise<HolidayBatchResult> {
    const rows = fixedOfficialHolidays(year);
    return this.addRows(actor, rows, 'official', {
      action: 'holiday.official_added',
      entityId: String(year),
    });
  }

  importRows(actor: AuthenticatedUser, input: HolidayImport): Promise<HolidayBatchResult> {
    return this.addRows(actor, input.rows, 'company', {
      action: 'holiday.imported',
      entityId: 'calendar',
    });
  }

  private async addRows(
    actor: AuthenticatedUser,
    rows: readonly HolidayRow[],
    kind: HolidayKind,
    record: { action: string; entityId: string },
  ): Promise<HolidayBatchResult> {
    return this.inTransaction(async (tx) => {
      const existing = await tx.holiday.findMany({
        where: { date: { in: rows.map((row) => asDbDate(row.date)) } },
        select: { date: true },
      });
      const taken = new Set<IsoDate>(existing.map((row) => toIsoDate(row.date)));
      const fresh = rows.filter((row) => !taken.has(row.date));
      await tx.holiday.createMany({
        data: fresh.map((row) => ({
          companyId: actor.companyId,
          date: asDbDate(row.date),
          kind,
          ...namesOf(row),
        })),
      });
      const result = { added: fresh.length, skipped: rows.length - fresh.length };
      await this.audit(tx, actor, record.entityId, record.action, {
        after: { ...result, dates: fresh.map((row) => row.date) },
      });
      await this.recalculate(
        tx,
        actor,
        fresh.map((row) => row.date),
      );
      return result;
    });
  }

  /** Attendance and leave over the dates follow the new calendar; returns how many people's approved leave changed. */
  private async recalculate(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    dates: readonly IsoDate[],
  ): Promise<number> {
    const change = { actorId: actor.id, at: this.clock.now() };
    await reflagAttendance(tx, dates, change);
    return recalculateForDates(tx, dates, change);
  }

  /** Without the admin's confirmation, a change to anyone's approved leave undoes the whole transaction. */
  private async recalculateConfirmed(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    dates: readonly IsoDate[],
    confirmed: boolean,
  ): Promise<void> {
    const people = await this.recalculate(tx, actor, dates);
    if (people > 0 && !confirmed)
      throw new ApiException('HOLIDAY_CHANGES_LEAVE', undefined, undefined, people);
  }

  /** One calendar change at a time, never while a request's days are being counted. A date clash on create or edit is a conflict the form can explain, not a server error. */
  private async inTransaction<T>(work: (tx: TenantTransaction) => Promise<T>): Promise<T> {
    try {
      return await this.tenant.db.$transaction(async (tx) => {
        await lockCompany(tx);
        return work(tx);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ApiException('HOLIDAY_EXISTS');
      throw error;
    }
  }

  private async find(tx: TenantTransaction, id: string): Promise<StoredHoliday> {
    const holiday = await tx.holiday.findFirst({ where: { id }, select: HOLIDAY_SELECT });
    if (!holiday) throw new ApiException('NOT_FOUND');
    return holiday;
  }

  private async audit(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    entityId: string,
    action: string,
    change: { before?: object; after?: object },
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        companyId: actor.companyId,
        actorId: actor.id,
        entityId,
        entityType: ENTITY,
        action,
        ...change,
      },
    });
  }
}
