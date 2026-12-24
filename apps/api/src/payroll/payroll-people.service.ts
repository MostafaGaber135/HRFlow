// Salaries, monthly allowances and deductions, the leaving date and the payroll settings. Every change has a start date
// and may not reach into a month that is already approved; earlier rows are never edited.
import { Injectable } from '@nestjs/common';
import {
  addDays,
  isoDateInTimeZone,
  normalizePayrollSettings,
  type IsoDate,
  type LeavingDate,
  type PayItemInput,
  type PayrollPerson,
  type PayrollPersonRow,
  type PayrollSettings,
  type SalaryInput,
} from '@hrflow/shared';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { auditPayroll, type PayrollAction } from './payroll-audit.js';
import { salaryOn } from './payroll-calculation.js';
import { bilingual, loadSalaries, openFrom } from './payroll-facts.js';

type Actor = Pick<AuthenticatedUser, 'id'>;
const NAMES = { nameAr: true, nameEn: true } as const;

@Injectable()
export class PayrollPeopleService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async settings(): Promise<PayrollSettings> {
    const company = await this.tenant.db.company.findFirstOrThrow({
      select: { payrollSettings: true },
    });
    return normalizePayrollSettings(company.payrollSettings);
  }

  async updateSettings(actor: Actor, settings: PayrollSettings): Promise<PayrollSettings> {
    await this.change(async (tx) => {
      await tx.company.updateMany({ data: { payrollSettings: settings } });
      await this.audit(tx, actor, 'payroll.settings_updated', requireCompanyId());
    });
    return this.settings();
  }

  async list(): Promise<PayrollPersonRow[]> {
    const { db } = this.tenant;
    const today = await this.today(db);
    const people = await db.user.findMany({
      select: { id: true, ...NAMES, status: true, department: { select: NAMES } },
      orderBy: [{ employeeNumber: 'asc' }, { id: 'asc' }],
    });
    const [salaries, items] = await Promise.all([
      loadSalaries(
        db,
        people.map(({ id }) => id),
      ),
      db.payItem.findMany({
        where: {
          startsOn: { lte: asDbDate(today) },
          OR: [{ endsOn: null }, { endsOn: { gte: asDbDate(today) } }],
        },
      }),
    ]);
    const sum = (userId: string, kind: 'allowance' | 'deduction') =>
      items
        .filter((item) => item.userId === userId && item.kind === kind)
        .reduce((total, item) => total + item.amountPiasters, 0);
    return people.map((person) => ({
      id: person.id,
      name: bilingual(person),
      department: person.department ? bilingual(person.department) : null,
      active: person.status === 'active',
      salaryPiasters: salaryOn(salaries.get(person.id) ?? [], today),
      allowancesPiasters: sum(person.id, 'allowance'),
      deductionsPiasters: sum(person.id, 'deduction'),
    }));
  }

  async read(id: string): Promise<PayrollPerson> {
    const { db } = this.tenant;
    const [person, open] = await Promise.all([
      db.user.findFirst({
        where: { id },
        select: {
          ...{ id: true, ...NAMES, status: true, joinedOn: true, leftOn: true },
          department: { select: NAMES },
          salaries: { orderBy: { startsOn: 'desc' }, include: { createdBy: { select: NAMES } } },
          payItems: { orderBy: [{ startsOn: 'desc' }, { createdAt: 'desc' }] },
        },
      }),
      openFrom(db),
    ]);
    if (!person) throw new ApiException('NOT_FOUND');
    const removable = (startsOn: Date) => open === null || toIsoDate(startsOn) >= open;
    return {
      id: person.id,
      name: bilingual(person),
      department: person.department ? bilingual(person.department) : null,
      active: person.status === 'active',
      joinedOn: toIsoDate(person.joinedOn),
      leftOn: person.leftOn ? toIsoDate(person.leftOn) : null,
      openFrom: open,
      salaries: person.salaries.map((row) => ({
        id: row.id,
        amountPiasters: row.amountPiasters,
        startsOn: toIsoDate(row.startsOn),
        by: bilingual(row.createdBy),
        removable: removable(row.startsOn),
      })),
      items: person.payItems.map((row) => ({
        id: row.id,
        kind: row.kind,
        name: row.name,
        amountPiasters: row.amountPiasters,
        startsOn: toIsoDate(row.startsOn),
        endsOn: row.endsOn ? toIsoDate(row.endsOn) : null,
        removable: removable(row.startsOn),
      })),
    };
  }

  /** A second salary from the same day replaces the first: that day is still open, so it was never paid. */
  async addSalary(actor: Actor, userId: string, input: SalaryInput): Promise<void> {
    await this.change(async (tx) => {
      await this.assertPerson(tx, userId);
      await this.assertOpen(tx, input.startsOn);
      const startsOn = asDbDate(input.startsOn);
      await tx.employeeSalary.deleteMany({ where: { userId, startsOn } });
      await tx.employeeSalary.create({
        data: {
          ...{ companyId: requireCompanyId(), userId, startsOn, createdById: actor.id },
          amountPiasters: input.amountPiasters,
          createdAt: this.clock.now(),
        },
      });
      await this.audit(tx, actor, 'payroll.salary_changed', userId);
    });
  }

  async removeSalary(actor: Actor, userId: string, id: string): Promise<void> {
    await this.change(async (tx) => {
      const row = await tx.employeeSalary.findFirst({ where: { id, userId } });
      if (!row) throw new ApiException('NOT_FOUND');
      await this.assertOpen(tx, toIsoDate(row.startsOn));
      await tx.employeeSalary.deleteMany({ where: { id, userId } });
      await this.audit(tx, actor, 'payroll.salary_changed', userId);
    });
  }

  async addItem(actor: Actor, userId: string, input: PayItemInput): Promise<void> {
    await this.change(async (tx) => {
      await this.assertPerson(tx, userId);
      await this.assertOpen(tx, input.startsOn);
      await tx.payItem.create({
        data: {
          ...{ companyId: requireCompanyId(), userId, createdById: actor.id },
          ...{ kind: input.kind, name: input.name, amountPiasters: input.amountPiasters },
          startsOn: asDbDate(input.startsOn),
          createdAt: this.clock.now(),
        },
      });
      await this.audit(tx, actor, 'payroll.item_changed', userId);
    });
  }

  /** Its last day; approved months that already paid it keep it. */
  async endItem(actor: Actor, userId: string, id: string, endsOn: IsoDate): Promise<void> {
    await this.change(async (tx) => {
      const row = await tx.payItem.findFirst({ where: { id, userId } });
      if (!row) throw new ApiException('NOT_FOUND');
      if (endsOn < toIsoDate(row.startsOn))
        throw new ApiException('VALIDATION_FAILED', { endsOn: 'too_small' });
      await this.assertOpen(tx, addDays(endsOn, 1));
      if (row.endsOn) await this.assertOpen(tx, addDays(toIsoDate(row.endsOn), 1));
      await tx.payItem.updateMany({ where: { id, userId }, data: { endsOn: asDbDate(endsOn) } });
      await this.audit(tx, actor, 'payroll.item_changed', userId);
    });
  }

  async removeItem(actor: Actor, userId: string, id: string): Promise<void> {
    await this.change(async (tx) => {
      const row = await tx.payItem.findFirst({ where: { id, userId } });
      if (!row) throw new ApiException('NOT_FOUND');
      await this.assertOpen(tx, toIsoDate(row.startsOn));
      await tx.payItem.deleteMany({ where: { id, userId } });
      await this.audit(tx, actor, 'payroll.item_changed', userId);
    });
  }

  async setLeavingDate(actor: Actor, userId: string, { leftOn }: LeavingDate): Promise<void> {
    await this.change(async (tx) => {
      const person = await tx.user.findFirst({ where: { id: userId }, select: { joinedOn: true } });
      if (!person) throw new ApiException('NOT_FOUND');
      if (leftOn && leftOn < toIsoDate(person.joinedOn))
        throw new ApiException('VALIDATION_FAILED', { leftOn: 'too_small' });
      await tx.user.updateMany({
        where: { id: userId },
        data: { leftOn: leftOn ? asDbDate(leftOn) : null },
      });
      await this.audit(tx, actor, 'payroll.leaving_date_changed', userId);
    });
  }

  private change(work: (tx: TenantTransaction) => Promise<void>): Promise<void> {
    return this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      await work(tx);
    });
  }

  private async assertPerson(tx: TenantTransaction, id: string): Promise<void> {
    if ((await tx.user.count({ where: { id } })) === 0) throw new ApiException('NOT_FOUND');
  }

  private async assertOpen(tx: TenantTransaction, date: IsoDate): Promise<void> {
    const open = await openFrom(tx);
    if (open !== null && date < open) throw new ApiException('PAYROLL_LOCKED');
  }

  private async today(db: TenantTransaction): Promise<IsoDate> {
    const { timeZone } = await db.company.findFirstOrThrow({ select: { timeZone: true } });
    return isoDateInTimeZone(this.clock.now(), timeZone);
  }

  private audit(tx: TenantTransaction, actor: Actor, action: PayrollAction, about: string) {
    return auditPayroll(tx, { actorId: actor.id, action, about, at: this.clock.now() });
  }
}
