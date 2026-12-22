// Changing the address of an account: the current password, then a code sent to the new address. The address only
// changes when that code comes back, and the old address is told about it.
import { Injectable } from '@nestjs/common';
import type { EmailChangeInput, Locale, OtpChallenge, OtpCheckInput } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { PasswordChangeService } from '../auth/password-change.service.js';
import { StepUpService } from '../auth/step-up.service.js';
import { ApiException } from '../common/api-exception.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';

@Injectable()
export class EmailChangeService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly passwords: PasswordChangeService,
    private readonly stepUp: StepUpService,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
  ) {}

  /** Does not say when the address belongs to somebody; that person gets a mail about it instead of a code. */
  async request(
    actor: AuthenticatedUser,
    { email, currentPassword, stepUp }: EmailChangeInput,
    locale: Locale,
    clientIp: string,
  ): Promise<OtpChallenge> {
    await this.passwords.assertCurrent(actor, currentPassword, 'change_email');
    // A code from the current mailbox first: the password alone must not move the account to another address.
    await this.stepUp.verify(actor, 'change_email', stepUp, clientIp);
    const challenge = await this.otp.open(
      { purpose: 'email_change', email, locale, userId: actor.id },
      clientIp,
    );
    await this.mails.add({ kind: 'otp', challengeId: challenge.challengeId });
    return challenge;
  }

  async confirm(actor: AuthenticatedUser, input: OtpCheckInput, clientIp: string): Promise<void> {
    const { email, userId } = await this.otp.check(input, ['email_change'], clientIp);
    if (userId !== actor.id) throw new ApiException('OTP_INVALID');
    try {
      const formerEmail = await this.store(actor.id, email);
      await this.mails.addQuietly([
        { kind: 'account', type: 'emailChanged', userId: actor.id, formerEmail },
      ]);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ApiException('EMAIL_TAKEN');
      throw error;
    }
  }

  private async store(id: string, email: string): Promise<string> {
    return this.tenant.db.$transaction(async (tx) => {
      const before = await tx.user.findFirstOrThrow({ where: { id }, select: { email: true } });
      await tx.user.update({ where: { id }, data: { email, emailVerifiedAt: new Date() } });
      await tx.passwordToken.deleteMany({ where: { userId: id, usedAt: null } });
      await tx.auditLog.create({
        data: {
          ...{ companyId: requireCompanyId(), actorId: id, entityId: id },
          action: 'account.email_changed',
          entityType: 'account',
          before: { email: before.email },
          after: { email },
        },
      });
      return before.email;
    });
  }
}
