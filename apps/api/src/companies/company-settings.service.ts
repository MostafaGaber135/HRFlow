// Company settings: working hours and the office (co.set), and the leave policies (lv.pol). Both parts save in one
// transaction with their audit rows; a part the caller may not manage is hidden and refused.
import { Injectable } from '@nestjs/common';
import {
  POLICY_LEAVE_TYPES,
  isoDateInTimeZone,
  yearOf,
  type CompanySettings,
  type LeavePolicySettings,
  type UpdateCompanySettings,
  type WorkplaceSettings,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { holdersOf } from '../notifications/notification-recipients.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';

type PolicyLeaveType = (typeof POLICY_LEAVE_TYPES)[number];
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
} as const;

/** The design asks for a medical report on sick leave only. */
const MEDICAL_REPORT_TYPE = 'sick';

async function readWorkplace(db: TenantTransaction): Promise<WorkplaceSettings> {
  const company = await db.company.findFirstOrThrow({ select: WORKPLACE_SELECT });
  const { officeLatitude: latitude, officeLongitude: longitude } = company;
  return {
    workingWeekdays: company.workingWeekdays,
    workStart: company.workStart,
    workEnd: company.workEnd,
    gracePeriodMinutes: company.gracePeriodMinutes,
    address: { ar: company.addressAr ?? '', en: company.addressEn ?? '' },
    office:
      latitude && longitude
        ? { latitude: latitude.toNumber(), longitude: longitude.toNumber() }
        : null,
    radiusMeters: company.geofenceRadiusMeters,
  };
}

async function readLeavePolicy(db: TenantTransaction): Promise<StoredLeavePolicy> {
  const [company, types] = await Promise.all([
    db.company.findFirstOrThrow({ select: { carryOverEnabled: true, carryOverMaxDays: true } }),
    db.leaveType.findMany({
      where: { key: { in: [...POLICY_LEAVE_TYPES] } },
      select: { key: true, yearlyAllowance: true, requiresAttachment: true },
    }),
  ]);
  const typeOf = (key: PolicyLeaveType) => types.find((type) => type.key === key);
  return {
    allowances: {
      annual: typeOf('annual')?.yearlyAllowance ?? 0,
      sick: typeOf('sick')?.yearlyAllowance ?? 0,
      casual: typeOf('casual')?.yearlyAllowance ?? 0,
    },
    ...company,
    medicalReportRequired: typeOf(MEDICAL_REPORT_TYPE)?.requiresAttachment ?? false,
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
    await tx.company.updateMany({
      data: {
        workingWeekdays: [...next.workingWeekdays].sort((a, b) => a - b),
        workStart: next.workStart,
        workEnd: next.workEnd,
        gracePeriodMinutes: next.gracePeriodMinutes,
        addressAr: next.address.ar || null,
        addressEn: next.address.en || null,
        officeLatitude: next.office?.latitude ?? null,
        officeLongitude: next.office?.longitude ?? null,
        geofenceRadiusMeters: next.radiusMeters,
      },
    });
    await this.audit(tx, actor, 'company.workplace_updated', before, next);
  }

  private async saveLeavePolicy(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    next: LeavePolicySettings,
  ): Promise<void> {
    const before = await readLeavePolicy(tx);
    await tx.company.updateMany({ data: { carryOverEnabled: next.carryOverEnabled } });
    await tx.leaveType.updateMany({
      where: { key: MEDICAL_REPORT_TYPE },
      data: { requiresAttachment: next.medicalReportRequired },
    });
    for (const type of POLICY_LEAVE_TYPES) {
      if (before.allowances[type] === next.allowances[type]) continue;
      await this.changeAllowance(tx, type, next.allowances[type]);
      await this.notifyPolicyManagers(tx, actor, type, next.allowances[type]);
    }
    await this.audit(tx, actor, 'company.leave_policy_updated', before, next);
  }

  /** A new allowance counts from the current year on; past years keep the days they had. */
  private async changeAllowance(
    tx: TenantTransaction,
    type: PolicyLeaveType,
    days: number,
  ): Promise<void> {
    const { timeZone } = await tx.company.findFirstOrThrow({ select: { timeZone: true } });
    const year = yearOf(isoDateInTimeZone(this.clock.now(), timeZone));
    await tx.leaveType.updateMany({ where: { key: type }, data: { yearlyAllowance: days } });
    await tx.leaveBalance.updateMany({
      where: { leaveType: { key: type }, year: { gte: year } },
      data: { allowanceDays: days },
    });
  }

  private async notifyPolicyManagers(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    leaveType: PolicyLeaveType,
    days: number,
  ): Promise<void> {
    const recipientIds = await holdersOf(tx, 'lv.pol', actor.id);
    await tx.notification.createMany({
      data: recipientIds.map((recipientId) => ({
        companyId: requireCompanyId(),
        recipientId,
        messageKey: 'policy.leaveUpdated',
        params: { leaveType, days },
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
