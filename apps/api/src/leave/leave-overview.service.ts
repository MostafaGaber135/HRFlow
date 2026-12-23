// Your own leave summary for the home screen (this leave year's annual, casual and sick balances, the Art. 125
// reminders and your four latest requests) and the fuller My balances page. Everything is read through the tenant client and filtered to the caller.
import { Injectable } from '@nestjs/common';
import {
  RECENT_REQUESTS_LIMIT,
  isoDateInTimeZone,
  leaveTypeKeySchema,
  type LeaveOverview,
  type MyLeaveBalances,
  type RecentRequest,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { Clock } from '../common/clock.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import {
  currentLeaveYear,
  homeBalances,
  loadLeavePerson,
  loadLeaveSetup,
  loadWarnings,
  loadYearPicture,
} from './leave-account.js';
import { annualStartsOn, loadMyBalances } from './leave-balances.js';
import { toIsoDate } from './leave-mapper.js';

@Injectable()
export class LeaveOverviewService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async overview(actor: AuthenticatedUser): Promise<LeaveOverview> {
    const db = this.tenant.db;
    const [setup, person] = await Promise.all([loadLeaveSetup(db), loadLeavePerson(db, actor.id)]);
    const now = this.clock.now();
    const year = currentLeaveYear(setup, isoDateInTimeZone(now, setup.timeZone));
    const [picture, recent] = await Promise.all([
      loadYearPicture(db, actor.id, setup, person, year),
      this.recent(actor.id),
    ]);
    return {
      year,
      balances: homeBalances(picture),
      annualStartsOn: annualStartsOn(person.joinedOn, setup, now),
      warnings: await loadWarnings(db, actor.id, picture),
      toSettle: picture.account.account.toSettle,
      recent,
    };
  }

  /** My balances: the person's own account, casual cap and every type this leave year. */
  balances(actor: AuthenticatedUser): Promise<MyLeaveBalances> {
    return loadMyBalances(this.tenant.db, actor.id, this.clock.now());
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
