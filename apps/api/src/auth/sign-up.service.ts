// Company sign-up: creates the company, its system roles and leave types, and the first user as Company Admin,
// all in one transaction, then starts a session. The company id is generated here, never read from the client.
import { Injectable } from '@nestjs/common';
import { DEFAULT_TIME_ZONE, isoDateInTimeZone, type SignUpInput } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import {
  createDefaultLeaveTypes,
  createSystemRoles,
  type Transaction,
} from '../companies/company-provisioning.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';
import { PasswordHasher } from './password-hasher.js';
import { SessionService, type StartedSession } from './session.service.js';

const UNIQUE_VIOLATION = 'P2002';

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

@Injectable()
export class SignUpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly sessions: SessionService,
  ) {}

  async signUp(input: SignUpInput, clientIp: string): Promise<StartedSession> {
    const attempt = await this.limiter.hit(
      throttleKeys.signUpIp(clientIp),
      AUTH_RATE_RULES.signUpPerIp,
    );
    if (!attempt.allowed)
      throw new ApiException('RATE_LIMITED', undefined, attempt.retryAfterSeconds);
    const passwordHash = await this.hasher.hash(input.password);
    try {
      const owner = await this.prisma.$transaction((tx) =>
        this.createCompany(tx, input, passwordHash),
      );
      return await this.sessions.start(owner, false);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ApiException('EMAIL_TAKEN');
      throw error;
    }
  }

  private async createCompany(tx: Transaction, input: SignUpInput, passwordHash: string) {
    const company = await tx.company.create({
      data: { nameAr: input.companyName, nameEn: input.companyName, teamSize: input.teamSize },
    });
    const adminRoleId = (await createSystemRoles(tx, company.id)).get('admin');
    if (!adminRoleId) throw new Error('System roles were created without an admin role');
    await createDefaultLeaveTypes(tx, company.id);
    const admin = await tx.user.create({
      data: {
        companyId: company.id,
        email: input.email,
        passwordHash,
        nameAr: input.fullName,
        nameEn: input.fullName,
        roleId: adminRoleId,
        joinedOn: new Date(`${isoDateInTimeZone(new Date(), DEFAULT_TIME_ZONE)}T00:00:00Z`),
      },
    });
    await tx.auditLog.create({
      data: {
        companyId: company.id,
        actorId: admin.id,
        action: 'company.created',
        entityType: 'company',
        entityId: company.id,
      },
    });
    return { userId: admin.id, companyId: company.id };
  }
}
