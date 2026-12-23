// Choosing a password without the old one, for forgotten passwords and for new employees: address, code from the
// e-mail, new password. A correct code gives a ten-minute, one-time pass; only its SHA-256 is stored.
import { Injectable } from '@nestjs/common';
import type { Locale, OtpChallenge, OtpCheckInput, PasswordPass } from '@hrflow/shared';
import { throttleKeys } from '../auth/auth-throttle.js';
import { PasswordHasher } from '../auth/password-hasher.js';
import { digestOf, newOpaqueToken } from '../auth/token-hash.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { DemoPolicy } from '../demo/demo-policy.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { RateLimiter } from '../security/rate-limiter.js';

const PASS_LIFETIME_MILLISECONDS = 10 * 60 * 1000;

/** People who already chose a password always pass; invited people only while their invite lasts. */
function stillInvited(user: { awaitingPassword: boolean; inviteExpiresAt: Date | null }): boolean {
  return !user.awaitingPassword || (user.inviteExpiresAt?.getTime() ?? 0) > Date.now();
}

export interface NewPassword {
  token: string;
  password: string;
  locale: Locale;
}

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
    private readonly demo: DemoPolicy,
  ) {}

  /**
   * Same answer, same work in the request: the mail worker finds out that an unknown address gets nothing.
   * Invited people get no code here: only their latest invite link can ask for one.
   */
  async requestCode(email: string, locale: Locale, clientIp: string): Promise<OtpChallenge> {
    // A shared demo account is treated like an unknown address.
    const user = this.demo.isDemoAccount(email)
      ? null
      : await this.prisma.user.findFirst({
          where: { email, status: 'active', awaitingPassword: false },
          select: { id: true },
        });
    const challenge = await this.otp.open(
      { purpose: 'password_reset', email, locale, ...(user ? { userId: user.id } : {}) },
      clientIp,
    );
    await this.mails.add({ kind: 'otp', challengeId: challenge.challengeId });
    return challenge;
  }

  async confirmCode(input: OtpCheckInput, clientIp: string): Promise<PasswordPass> {
    const { userId, email } = await this.otp.check(input, ['password_reset'], clientIp);
    // An address changed since the code was sent no longer opens the account.
    const user = await this.prisma.user.findFirst({
      where: { id: userId ?? '', email, status: 'active' },
      select: { id: true, companyId: true, awaitingPassword: true, inviteExpiresAt: true },
    });
    if (!user || !stillInvited(user) || this.demo.isDemoAccount(email))
      throw new ApiException('OTP_EXPIRED');
    const token = newOpaqueToken();
    await this.prisma.$transaction([
      this.prisma.passwordToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.passwordToken.create({
        data: {
          ...{ companyId: user.companyId, userId: user.id },
          purpose: user.awaitingPassword ? 'invite' : 'reset',
          tokenHash: digestOf(token),
          expiresAt: new Date(Date.now() + PASS_LIFETIME_MILLISECONDS),
        },
      }),
    ]);
    return { token };
  }

  /** Spends the pass, sets the password and ends every session. Unknown, used and expired passes answer alike. */
  async setPassword({ token, password, locale }: NewPassword): Promise<void> {
    const pass = await this.prisma.passwordToken.findFirst({
      where: {
        tokenHash: digestOf(token),
        usedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: 'active' },
      },
      include: { user: { select: { email: true } } },
    });
    if (!pass || this.demo.isDemoAccount(pass.user.email)) throw new ApiException('LINK_INVALID');
    const passwordHash = await this.hasher.hash(password);
    await this.store(pass, passwordHash, locale);
    // Codes sent before the reset (to sign in, to change something) stop working with the old password.
    await this.otp.cancelOpen(pass.userId);
    await this.limiter.reset(throttleKeys.signInEmail(pass.user.email));
    const type = pass.purpose === 'invite' ? 'welcome' : 'passwordChanged';
    await this.mails.addQuietly([{ kind: 'account', type, userId: pass.userId }]);
  }

  private async store(
    pass: { id: string; userId: string; companyId: string; purpose: 'invite' | 'reset' },
    passwordHash: string,
    locale: Locale,
  ): Promise<void> {
    const { id, userId, companyId, purpose } = pass;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordToken.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count === 0) throw new ApiException('LINK_INVALID');
      // The code has just proved the address, so this also confirms it.
      const { locale: saved } = await tx.user.update({
        where: { id: userId },
        data: {
          ...{ passwordHash, passwordChangedAt: now, passwordResetRequired: false },
          ...{ awaitingPassword: false, emailVerifiedAt: now },
          ...{ inviteTokenHash: null, inviteExpiresAt: null },
        },
        select: { locale: true },
      });
      if (!saved) await tx.user.update({ where: { id: userId }, data: { locale } });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      const action = purpose === 'invite' ? 'account.invite_accepted' : 'account.password_reset';
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action, entityType: 'account', entityId: userId },
      });
    });
  }
}
