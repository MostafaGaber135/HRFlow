// Your own leave summary for the home screen: this year's annual, sick and casual balances and your four
// latest requests. Everything is read through the tenant client and filtered to the caller.
import { Injectable } from '@nestjs/common';
import {
  HOME_BALANCE_TYPES,
  RECENT_REQUESTS_LIMIT,
  isoDateInTimeZone,
  leaveTypeKeySchema,
  yearOf,
  type LeaveBalanceSummary,
  type LeaveOverview,
  type RecentRequest,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { Clock } from '../common/clock.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { loadBalances } from './leave-balances.js';
import { toIsoDate } from './leave-mapper.js';

const NO_BALANCE = { totalDays: 0, usedDays: 0, remainingDays: 0 };

@Injectable()
export class LeaveOverviewService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async overview(actor: AuthenticatedUser): Promise<LeaveOverview> {
    const company = await this.tenant.db.company.findFirstOrThrow({ select: { timeZone: true } });
    const year = yearOf(isoDateInTimeZone(this.clock.now(), company.timeZone));
    const [balances, recent] = await Promise.all([
      this.balances(actor.id, year),
      this.recent(actor.id),
    ]);
    return { year, balances, recent };
  }

  private async balances(userId: string, year: number): Promise<LeaveBalanceSummary[]> {
    const balances = await loadBalances(this.tenant.db, userId, [year]);
    return HOME_BALANCE_TYPES.map((type) => {
      const found = balances.find((balance) => balance.type === type);
      const { totalDays, usedDays, remainingDays } = found ?? NO_BALANCE;
      return { type, totalDays, usedDays, remainingDays };
    });
  }

  private async recent(userId: string): Promise<RecentRequest[]> {
    const rows = await this.tenant.db.leaveRequest.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: RECENT_REQUESTS_LIMIT,
      select: {
        id: true,
        code: true,
        startDate: true,
        endDate: true,
        workingDays: true,
        status: true,
        leaveType: { select: { key: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      type: leaveTypeKeySchema.parse(row.leaveType.key),
      from: toIsoDate(row.startDate),
      to: toIsoDate(row.endDate),
      days: row.workingDays,
      status: row.status,
    }));
  }
}
