// Sensitive details of one employee (pp.sens): birth date, gender, disability, hazardous or remote work and earlier
// service. They exist only for the leave rules (see employee-sensitive.ts in shared). The audit log records which
// fields changed, never their values, and nobody changes their own.
import { Injectable } from '@nestjs/common';
import { SENSITIVE_FIELDS, genderSchema, type EmployeeSensitive } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { toIsoDate } from '../attendance/day-status.js';
import { auditEmployee } from './employee-audit.js';

const SENSITIVE_SELECT = {
  birthDate: true,
  gender: true,
  hasDisability: true,
  hardshipWork: true,
  priorServiceMonths: true,
} as const;

/** A person of another company is "not found", like any id the caller cannot see. */
async function readSensitive(db: TenantTransaction, userId: string): Promise<EmployeeSensitive> {
  const user = await db.user.findFirst({ where: { id: userId }, select: SENSITIVE_SELECT });
  if (!user) throw new ApiException('NOT_FOUND');
  return {
    birthDate: user.birthDate ? toIsoDate(user.birthDate) : null,
    gender: user.gender ? genderSchema.parse(user.gender) : null,
    disability: user.hasDisability,
    hardship: user.hardshipWork,
    priorServiceMonths: user.priorServiceMonths,
  };
}

@Injectable()
export class EmployeeSensitiveService {
  constructor(private readonly tenant: TenantPrismaService) {}

  read(userId: string): Promise<EmployeeSensitive> {
    return readSensitive(this.tenant.db, userId);
  }

  async update(
    actor: AuthenticatedUser,
    userId: string,
    next: EmployeeSensitive,
  ): Promise<EmployeeSensitive> {
    if (actor.id === userId) throw new ApiException('FORBIDDEN');
    await this.tenant.db.$transaction(async (tx) => {
      const before = await readSensitive(tx, userId);
      const changed = SENSITIVE_FIELDS.filter((field) => before[field] !== next[field]);
      if (changed.length === 0) return;
      await tx.user.updateMany({
        where: { id: userId },
        data: {
          birthDate: next.birthDate ? new Date(`${next.birthDate}T00:00:00Z`) : null,
          gender: next.gender,
          hasDisability: next.disability,
          hardshipWork: next.hardship,
          priorServiceMonths: next.priorServiceMonths,
        },
      });
      await auditEmployee(tx, {
        actorId: actor.id,
        action: 'employee.sensitive_updated',
        entityId: userId,
        before: null,
        after: { changed },
      });
    });
    return this.read(userId);
  }
}
