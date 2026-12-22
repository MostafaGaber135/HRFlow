// Company sign-up in two steps. The form only stores a pending registration and sends a code; the company, its
// roles and its first admin are created when the code proves that the address belongs to the person.
import { Injectable } from '@nestjs/common';
import {
  DEFAULT_TIME_ZONE,
  isoDateInTimeZone,
  type OtpChallenge,
  type OtpCheckInput,
  type SignUpInput,
} from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import {
  createDefaultDepartments,
  createDefaultLeaveTypes,
  createSystemRoles,
  defaultLeaveSettings,
  type Transaction,
} from '../companies/company-provisioning.js';
import { PrismaService } from '../database/prisma.service.js';
import type { PendingRegistration } from '../generated/prisma/client.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';
import { PasswordHasher } from './password-hasher.js';
import type { SessionOwner } from './refresh-token.service.js';
import { SessionService, type StartedSession } from './session.service.js';

const PENDING_LIFETIME_MILLISECONDS = 24 * 60 * 60 * 1000;

@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly sessions: SessionService,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
  ) {}

  /** The answer and the work are the same when the address already has an account; its owner gets a mail instead. */
  async start(input: SignUpInput, clientIp: string): Promise<OtpChallenge> {
    const attempt = await this.limiter.hit(
      throttleKeys.signUpIp(clientIp),
      AUTH_RATE_RULES.signUpPerIp,
    );
    if (!attempt.allowed)
      throw new ApiException('RATE_LIMITED', undefined, attempt.retryAfterSeconds);
    const passwordHash = await this.hasher.hash(input.password);
    const { email, companyName, fullName, teamSize, locale } = input;
    const registration = await this.prisma.pendingRegistration.create({
      data: {
        ...{ email, companyName, fullName, teamSize, locale, passwordHash },
        expiresAt: new Date(Date.now() + PENDING_LIFETIME_MILLISECONDS),
      },
    });
    return this.sendCode(registration, clientIp);
  }

  async sendCode(
    { id, email, locale }: PendingRegistration,
    clientIp: string,
  ): Promise<OtpChallenge> {
    const challenge = await this.otp.open(
      { purpose: 'sign_up', email, locale, registrationId: id },
      clientIp,
    );
    await this.mails.add({ kind: 'otp', challengeId: challenge.challengeId });
    return challenge;
  }

  /** A correct code creates the account (or confirms an existing one) and signs the person in. */
  async confirm(
    input: OtpCheckInput,
    clientIp: string,
    device: string | null,
  ): Promise<{ started: StartedSession; accountCreated: boolean }> {
    const challenge = await this.otp.check(input, ['sign_up', 'verify_email'], clientIp);
    const owner = challenge.registrationId
      ? await this.createAccount(challenge.registrationId)
      : await this.confirmAccount(challenge.userId ?? '');
    await this.mails.addQuietly([{ kind: 'account', type: 'welcome', userId: owner.userId }]);
    return {
      started: await this.sessions.start(owner, { persistent: false, device }),
      accountCreated: Boolean(challenge.registrationId),
    };
  }

  private async confirmAccount(userId: string): Promise<SessionOwner> {
    const user = await this.prisma.user.update({
      where: { id: userId, status: 'active' },
      data: { emailVerifiedAt: new Date() },
      select: { id: true, companyId: true },
    });
    return { userId: user.id, companyId: user.companyId };
  }

  private async createAccount(registrationId: string): Promise<SessionOwner> {
    const registration = await this.prisma.pendingRegistration.findFirst({
      where: { id: registrationId, expiresAt: { gt: new Date() } },
    });
    if (!registration) throw new ApiException('OTP_EXPIRED');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const owner = await this.createCompany(tx, registration);
        await tx.pendingRegistration.deleteMany({ where: { email: registration.email } });
        return owner;
      });
    } catch (error) {
      // Only the owner of the address gets this far, so the answer reveals nothing to others.
      if (isUniqueViolation(error)) throw new ApiException('EMAIL_TAKEN');
      throw error;
    }
  }

  private async createCompany(
    tx: Transaction,
    { companyName, fullName, teamSize, email, passwordHash, locale }: PendingRegistration,
  ): Promise<SessionOwner> {
    const today = isoDateInTimeZone(new Date(), DEFAULT_TIME_ZONE);
    const names = { nameAr: companyName, nameEn: companyName };
    const company = await tx.company.create({
      data: { ...names, teamSize, defaultLocale: locale, ...defaultLeaveSettings(today) },
    });
    const adminRoleId = (await createSystemRoles(tx, company.id)).get('admin');
    if (!adminRoleId) throw new Error('System roles were created without an admin role');
    await createDefaultDepartments(tx, company.id);
    await createDefaultLeaveTypes(tx, company.id);
    const admin = await tx.user.create({
      data: {
        companyId: company.id,
        email,
        passwordHash,
        nameAr: fullName,
        nameEn: fullName,
        roleId: adminRoleId,
        isOwner: true,
        locale,
        emailVerifiedAt: new Date(),
        joinedOn: new Date(`${today}T00:00:00Z`),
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
