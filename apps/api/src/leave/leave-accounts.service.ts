// HR's view of one person's annual-leave account and its manual adjustments (lv.pol). An adjustment is its own row
// with a reason and an audit entry; used days and requests are never edited. Nobody adjusts their own account.
import { Injectable } from '@nestjs/common';
import {
  availableIn,
  isoDateInTimeZone,
  type LeaveAccountView,
  type LeaveAdjustment,
  type LeaveAdjustmentInput,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import {
  currentLeaveYear,
  loadAnnualAccount,
  loadLeavePerson,
  loadLeaveSetup,
} from './leave-account.js';
import { annualStartsOn, toAccountYear } from './leave-balances.js';
import { lockPerson } from './leave-checks.js';
import { PERSON_SELECT, toPerson } from './leave-mapper.js';

const ADJUSTMENT_SELECT = {
  id: true,
  year: true,
  days: true,
  reason: true,
  createdAt: true,
  createdBy: { select: PERSON_SELECT },
} as const;

@Injectable()
export class LeaveAccountsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  /** A person of another company is "not found", like any id the caller cannot see. */
  async account(userId: string): Promise<LeaveAccountView> {
    const db = this.tenant.db;
    const [setup, person] = await Promise.all([loadLeaveSetup(db), loadLeavePerson(db, userId)]);
    const currentYear = currentLeaveYear(
      setup,
      isoDateInTimeZone(this.clock.now(), setup.timeZone),
    );
    const [{ account, years }, adjustments] = await Promise.all([
      loadAnnualAccount(db, userId, setup, person, currentYear),
      db.leaveAdjustment.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: ADJUSTMENT_SELECT,
      }),
    ]);
    return {
      currentYear,
      annualStartsOn: annualStartsOn(person.joinedOn, setup, this.clock.now()),
      available: account.available,
      toSettle: account.toSettle,
      overdrawn: account.overdrawn,
      years: years.map((entry) => toAccountYear(entry, account)),
      adjustments: adjustments.map(toAdjustment),
    };
  }

  async adjust(
    actor: AuthenticatedUser,
    userId: string,
    input: LeaveAdjustmentInput,
  ): Promise<LeaveAccountView> {
    if (actor.id === userId) throw new ApiException('FORBIDDEN');
    await this.tenant.db.$transaction(async (tx) => {
      await loadLeavePerson(tx, userId);
      await lockPerson(tx, userId);
      const current = await this.checkYear(tx, input.year);
      const adjustment = await tx.leaveAdjustment.create({
        data: {
          companyId: requireCompanyId(),
          userId,
          ...input,
          createdById: actor.id,
          createdAt: this.clock.now(),
        },
        select: { id: true },
      });
      if (input.days < 0) await checkNotBelowZero(tx, userId, [current, input.year]);
      await tx.auditLog.create({
        data: {
          companyId: requireCompanyId(),
          actorId: actor.id,
          action: 'leave.balance_adjusted',
          entityType: 'employee',
          entityId: userId,
          after: { adjustmentId: adjustment.id, ...input },
        },
      });
    });
    return this.account(userId);
  }

  /** Only a year of the account: from its first year to the next leave year. Returns the current one. */
  private async checkYear(tx: TenantTransaction, year: number): Promise<number> {
    const setup = await loadLeaveSetup(tx);
    const current = currentLeaveYear(setup, isoDateInTimeZone(this.clock.now(), setup.timeZone));
    if (year < setup.startYear) throw new ApiException('VALIDATION_FAILED', { year: 'too_small' });
    if (year > current + 1) throw new ApiException('VALIDATION_FAILED', { year: 'too_big' });
    return current;
  }
}

/** Removing days may not leave a person owing days, this leave year or in the year they are removed from. */
async function checkNotBelowZero(
  tx: TenantTransaction,
  userId: string,
  years: readonly number[],
): Promise<void> {
  const [setup, person] = await Promise.all([loadLeaveSetup(tx), loadLeavePerson(tx, userId)]);
  const { ledger } = await loadAnnualAccount(tx, userId, setup, person, Math.max(...years));
  if (years.some((year) => availableIn(ledger, year) < 0))
    throw new ApiException('ADJUSTMENT_BELOW_ZERO');
}

function toAdjustment(row: {
  id: string;
  year: number;
  days: number;
  reason: string;
  createdAt: Date;
  createdBy: { id: string; nameAr: string; nameEn: string } | null;
}): LeaveAdjustment {
  return {
    id: row.id,
    year: row.year,
    days: row.days,
    reason: row.reason,
    by: row.createdBy ? toPerson(row.createdBy) : null,
    at: row.createdAt.toISOString(),
  };
}
