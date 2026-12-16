// At the start of a year, carries unused annual leave into it: up to the company's maximum, and only where the
// "carry over" switch is on. Sick and casual leave never carry over.
import { Injectable } from '@nestjs/common';
import { isoDateInTimeZone, yearOf } from '@hrflow/shared';
import { Clock } from '../common/clock.js';
import { loadBalances } from '../leave/leave-balances.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';
import { isDone, lockCompany, markDone } from './once-per-period.js';

const CHECK_EVERY_MINUTES = 60;
const ACTION = 'leave.carried_over';
const CARRIED_TYPE = 'annual';
/** A company with hundreds of people writes one row each; Prisma's default five seconds could be short. */
const TRANSACTION_TIMEOUT_MILLISECONDS = 60_000;

@Injectable()
export class LeaveCarryOverJob implements CompanyJob {
  readonly name = 'leave-carry-over';
  readonly everyMilliseconds = minutes(CHECK_EVERY_MINUTES);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async run(): Promise<void> {
    const { db } = this.tenant;
    const company = await db.company.findFirstOrThrow({
      select: {
        timeZone: true,
        createdAt: true,
        carryOverEnabled: true,
        carryOverMaxDays: true,
      },
    });
    const year = yearOf(isoDateInTimeZone(this.clock.now(), company.timeZone));
    const createdIn = yearOf(isoDateInTimeZone(company.createdAt, company.timeZone));
    if (createdIn >= year || (await isDone(db, ACTION, String(year)))) return;
    const maximum = company.carryOverEnabled ? company.carryOverMaxDays : 0;
    await db.$transaction(
      async (tx) => {
        await lockCompany(tx);
        if (await isDone(tx, ACTION, String(year))) return;
        const people = maximum > 0 ? await this.carryOver(tx, year, maximum) : 0;
        await markDone(tx, ACTION, String(year), { people, maximum });
      },
      { timeout: TRANSACTION_TIMEOUT_MILLISECONDS },
    );
  }

  /** Returns how many people got days. */
  private async carryOver(tx: TenantTransaction, year: number, maximum: number): Promise<number> {
    const leaveType = await tx.leaveType.findFirst({
      where: { key: CARRIED_TYPE, yearlyAllowance: { not: null } },
      select: { id: true, yearlyAllowance: true },
    });
    if (!leaveType) return 0;
    const people = await tx.user.findMany({
      where: { status: 'active', joinedOn: { lt: new Date(Date.UTC(year, 0, 1)) } },
      select: { id: true },
    });
    let carried = 0;
    for (const { id: userId } of people) {
      const [balance] = (await loadBalances(tx, userId, [year - 1])).filter(
        ({ type }) => type === CARRIED_TYPE,
      );
      const carriedOverDays = Math.min(balance?.remainingDays ?? 0, maximum);
      if (carriedOverDays <= 0) continue;
      const key = { userId, leaveTypeId: leaveType.id, year };
      await tx.leaveBalance.upsert({
        where: { userId_leaveTypeId_year: key },
        create: {
          companyId: requireCompanyId(),
          ...key,
          allowanceDays: leaveType.yearlyAllowance ?? 0,
          carriedOverDays,
        },
        update: { carriedOverDays },
      });
      carried += 1;
    }
    return carried;
  }
}
