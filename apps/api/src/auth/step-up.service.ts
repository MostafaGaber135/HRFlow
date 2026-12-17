// Step-up for sensitive changes. Knowing the password is not enough to sign the owner out or take the account over:
// the change also needs a fresh code from the account's own mailbox, asked for this change and spent by it.
import { Injectable, Logger } from '@nestjs/common';
import type { Locale, OtpChallenge, StepUpAction, StepUpProof } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { RateLimiter, type RateRule } from '../security/rate-limiter.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import { PasswordChangeService } from './password-change.service.js';

const HOUR = 60 * 60;
/** Codes one person may ask for in an hour, over all changes; the per-address code limits apply as well. */
export const STEP_UP_RATE_RULE = { limit: 10, windowSeconds: HOUR } as const satisfies RateRule;
export const stepUpThrottleKey = (userId: string) => `step-up:user:${userId}`;

@Injectable()
export class StepUpService {
  private readonly logger = new Logger(StepUpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordChangeService,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
    private readonly limiter: RateLimiter,
  ) {}

  /** Checks the password, then mails a code to the account's current address. */
  async request(
    actor: AuthenticatedUser,
    { action, currentPassword }: { action: StepUpAction; currentPassword: string },
    locale: Locale,
    clientIp: string,
  ): Promise<OtpChallenge> {
    const decision = await this.limiter.hit(stepUpThrottleKey(actor.id), STEP_UP_RATE_RULE);
    if (!decision.allowed)
      throw new ApiException('RATE_LIMITED', undefined, decision.retryAfterSeconds);
    await this.passwords.assertCurrent(actor, currentPassword);
    const { email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.id },
      select: { email: true },
    });
    const challenge = await this.otp.open(
      { purpose: 'step_up', email, locale, userId: actor.id, stepUpAction: action },
      clientIp,
    );
    await this.mails.add({ kind: 'otp', challengeId: challenge.challengeId });
    await this.audit(actor, 'account.step_up_requested', action);
    return challenge;
  }

  /**
   * Spends the code, which must be this person's, for this change, sent to the address the account still has.
   * Any mismatch answers like a wrong code, so it tells nothing about other people's challenges.
   */
  async verify(
    actor: AuthenticatedUser,
    action: StepUpAction,
    proof: StepUpProof,
    clientIp: string,
  ): Promise<void> {
    const challenge = await this.otp.check(proof, ['step_up'], clientIp);
    const user = await this.prisma.user.findUnique({
      where: { id: actor.id },
      select: { email: true },
    });
    const fits =
      challenge.userId === actor.id &&
      challenge.stepUpAction === action &&
      challenge.email === user?.email;
    if (!fits) {
      this.logger.warn(`A step-up code was offered for a change it was not asked for (${action})`);
      await this.audit(actor, 'account.step_up_mismatch', action);
      throw new ApiException('OTP_INVALID');
    }
    await this.audit(actor, 'account.step_up_passed', action);
  }

  private async audit(actor: AuthenticatedUser, auditAction: string, change: StepUpAction) {
    await this.prisma.auditLog.create({
      data: {
        ...{ companyId: actor.companyId, actorId: actor.id, entityId: actor.id },
        action: auditAction,
        entityType: 'account',
        after: { change },
      },
    });
  }
}
