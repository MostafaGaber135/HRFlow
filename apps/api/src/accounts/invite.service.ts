// The accept-invite page: who the link is for, and a code to the invited address. Unknown, replaced and
// expired links all answer LINK_INVALID; the code itself is checked like a password-reset code.
import { Injectable } from '@nestjs/common';
import type { InviteDetails, Locale, OtpChallenge } from '@hrflow/shared';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { openInvite } from './invite-links.js';

@Injectable()
export class InviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
  ) {}

  async details(token: string, clientIp: string): Promise<InviteDetails> {
    const { email, inviteExpiresAt } = await this.invited(token, clientIp);
    return { email, expiresAt: inviteExpiresAt.toISOString() };
  }

  async requestCode(token: string, locale: Locale, clientIp: string): Promise<OtpChallenge> {
    const { id, email } = await this.invited(token, clientIp);
    const challenge = await this.otp.open(
      { purpose: 'password_reset', email, locale, userId: id },
      clientIp,
    );
    await this.mails.add({ kind: 'otp', challengeId: challenge.challengeId });
    return challenge;
  }

  private async invited(token: string, clientIp: string) {
    const { allowed, retryAfterSeconds } = await this.limiter.hit(
      throttleKeys.inviteIp(clientIp),
      AUTH_RATE_RULES.inviteLookupsPerIp,
    );
    if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
    const user = await this.prisma.user.findFirst({
      where: openInvite(token),
      select: { id: true, email: true, inviteExpiresAt: true },
    });
    if (!user?.inviteExpiresAt) throw new ApiException('LINK_INVALID');
    return { ...user, inviteExpiresAt: user.inviteExpiresAt };
  }
}
