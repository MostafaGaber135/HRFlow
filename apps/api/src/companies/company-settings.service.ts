// Company settings: working hours and the office (co.set), and the leave policies (lv.pol). Both parts save in one
// transaction with their audit rows; a part the caller may not manage is hidden and refused.
import { Injectable } from '@nestjs/common';
import {
  isoDateInTimeZone,
  LEGAL_BASELINE,
  normalizeLeavePolicy,
  type CompanySettings,
  type LeavePolicy,
  type UpdateCompanySettings,
  type WorkplaceSettings,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { recalculateFutureLeave } from '../leave/leave-recalculation.js';
import { holdersOf } from '../notifications/notification-recipients.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';

type StoredLeavePolicy = NonNullable<CompanySettings['leavePolicy']>;

const WORKPLACE_SELECT = {
  workingWeekdays: true,
  workStart: true,
  workEnd: true,
  gracePeriodMinutes: true,
  addressAr: true,
  addressEn: true,
  officeLatitude: true,
  officeLongitude: true,
  geofenceRadiusMeters: true,
  officeRestricted: true,
} as const;

async function readWorkplace(db: TenantTransaction): Promise<WorkplaceSettings> {
  const company = await db.company.findFirstOrThrow({ select: WORKPLACE_SELECT });
  const { officeLatitude: latitude, officeLongitude: longitude } = company;
  return {
    workingWeekdays: company.workingWeekdays,
    workStart: company.workStart,
    workEnd: company.workEnd,
    gracePeriodMinutes: company.gracePeriodMinutes,
    address: { ar: company.addressAr ?? '', en: company.addressEn ?? '' },
    officeRestricted: company.officeRestricted,
    office:
      latitude && longitude
        ? { latitude: latitude.toNumber(), longitude: longitude.toNumber() }
        : null,
    radiusMeters: company.geofenceRadiusMeters,
  };
}

/** The stored policy, with any value below the legal baseline lifted to it (leave-policy.ts). */
async function readLeavePolicy(db: TenantTransaction): Promise<StoredLeavePolicy> {
  const company = await db.company.findFirstOrThrow({
    select: { leavePolicy: true, leaveBaselineVersion: true },
  });
  return {
    ...normalizeLeavePolicy(company.leavePolicy),
    baselineVersion: company.leaveBaselineVersion,
  };
}

@Injectable()
export class CompanySettingsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async read(actor: AuthenticatedUser): Promise<CompanySettings> {
    const { db } = this.tenant;
    const [workplace, leavePolicy] = await Promise.all([
      actor.permissions.has('co.set') ? readWorkplace(db) : null,
      actor.permissions.has('lv.pol') ? readLeavePolicy(db) : null,
    ]);
    return { workplace, leavePolicy };
  }

  async update(
    actor: AuthenticatedUser,
    { workplace, leavePolicy }: UpdateCompanySettings,
  ): Promise<CompanySettings> {
    if (workplace && !actor.permissions.has('co.set')) throw new ApiException('FORBIDDEN');
    if (leavePolicy && !actor.permissions.has('lv.pol')) throw new ApiException('FORBIDDEN');
    await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      if (workplace) await this.saveWorkplace(tx, actor, workplace);
      if (leavePolicy) await this.saveLeavePolicy(tx, actor, leavePolicy);
    });
    return this.read(actor);
  }

  private async saveWorkplace(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    next: WorkplaceSettings,
  ): Promise<void> {
    const before = await readWorkplace(tx);
    const workingWeekdays = [...next.workingWeekdays].sort((a, b) => a - b);
    await tx.company.updateMany({
      data: {
        workingWeekdays,
        workStart: next.workStart,
        workEnd: next.workEnd,
        gracePeriodMinutes: next.gracePeriodMinutes,
        addressAr: next.address.ar || null,
        addressEn: next.address.en || null,
        officeLatitude: next.office?.latitude ?? null,
        officeLongitude: next.office?.longitude ?? null,
        geofenceRadiusMeters: next.radiusMeters,
        officeRestricted: next.officeRestricted,
      },
    });
    await this.audit(tx, actor, 'company.workplace_updated', before, next);
    const weekBefore = [...before.workingWeekdays].sort((a, b) => a - b);
    if (weekBefore.join() !== workingWeekdays.join()) await this.recountLeave(tx, actor);
  }

  private async recountLeave(tx: TenantTransaction, actor: AuthenticatedUser): Promise<void> {
    const { timeZone } = await tx.company.findFirstOrThrow({ select: { timeZone: true } });
    const at = this.clock.now();
    await recalculateFutureLeave(tx, isoDateInTimeZone(at, timeZone), { actorId: actor.id, at });
  }

  /** The schema already refused anything below the legal minimum; the policy applies from the next calculation on. */
  private async saveLeavePolicy(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    next: LeavePolicy,
  ): Promise<void> {
    const before = await readLeavePolicy(tx);
    const policy = normalizeLeavePolicy(next);
    const unchanged =
      JSON.stringify(policy) === JSON.stringify(normalizeLeavePolicy(before)) &&
      before.baselineVersion === LEGAL_BASELINE.version;
    if (unchanged) return;
    await tx.company.updateMany({
      data: { leavePolicy: policy, leaveBaselineVersion: LEGAL_BASELINE.version },
    });
    const after = { ...policy, baselineVersion: LEGAL_BASELINE.version };
    await this.audit(tx, actor, 'company.leave_policy_updated', before, after);
    await this.notifyPolicyManagers(tx, actor);
  }

  private async notifyPolicyManagers(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const recipientIds = await holdersOf(tx, 'lv.pol', actor.id);
    await tx.notification.createMany({
      data: recipientIds.map((recipientId) => ({
        companyId: requireCompanyId(),
        recipientId,
        messageKey: 'policy.leaveRulesUpdated',
        params: {},
        tone: 'success' as const,
        createdAt: this.clock.now(),
      })),
    });
  }

  private async audit(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    action: string,
    before: Prisma.InputJsonObject,
    after: Prisma.InputJsonObject,
  ): Promise<void> {
    const companyId = requireCompanyId();
    await tx.auditLog.create({
      data: {
        companyId,
        actorId: actor.id,
        action,
        entityType: 'company',
        entityId: companyId,
        before,
        after,
      },
    });
  }
}
