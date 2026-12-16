// One-time links for setting a password: an invite (3 days) or a reset (1 hour). Only a SHA-256 of the token is
// stored, a new link replaces the old one, and using a link signs the person out everywhere.
import { Inject, Injectable } from '@nestjs/common';
import type { PasswordResetInput } from '@hrflow/shared';
import { throttleKeys } from '../auth/auth-throttle.js';
import { PasswordHasher } from '../auth/password-hasher.js';
import { digestOf, newOpaqueToken } from '../auth/token-hash.js';
import { ApiException } from '../common/api-exception.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PrismaService } from '../database/prisma.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { MailTransport } from './mail-transport.js';
import { passwordMail, type LinkPurpose } from './password-mail.js';

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;
const LIFETIME_HOURS: Record<LinkPurpose, number> = { invite: 72, reset: 1 };
const PAGE: Record<LinkPurpose, string> = { invite: '/accept-invite', reset: '/reset-password' };

@Injectable()
export class PasswordLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly mail: MailTransport,
    private readonly limiter: RateLimiter,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  /** Creates a link and mails it. Deactivated and deleted people get nothing, and the result is false. */
  async send(userId: string, purpose: LinkPurpose): Promise<boolean> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: 'active' },
      include: { company: { select: { nameAr: true, nameEn: true } } },
    });
    if (!user) return false;
    const token = newOpaqueToken();
    const expiresAt = new Date(Date.now() + LIFETIME_HOURS[purpose] * MILLISECONDS_PER_HOUR);
    await this.prisma.$transaction([
      this.prisma.passwordToken.deleteMany({ where: { userId, usedAt: null } }),
      this.prisma.passwordToken.create({
        data: { companyId: user.companyId, userId, purpose, tokenHash: digestOf(token), expiresAt },
      }),
    ]);
    await this.mail.send(
      passwordMail({
        purpose,
        to: user.email,
        link: this.linkTo(purpose, token),
        person: { ar: user.nameAr, en: user.nameEn },
        company: { ar: user.company.nameAr, en: user.company.nameEn },
      }),
    );
    return true;
  }

  /** Spends the link and sets the password. Unknown, used and expired links all get the same answer. */
  async setPassword({ token, password }: PasswordResetInput): Promise<void> {
    const link = await this.prisma.passwordToken.findFirst({
      where: {
        tokenHash: digestOf(token),
        usedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: 'active' },
      },
      include: { user: { select: { email: true } } },
    });
    if (!link) throw new ApiException('LINK_INVALID');
    const passwordHash = await this.hasher.hash(password);
    const { id, userId, companyId, purpose } = link;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordToken.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count === 0) throw new ApiException('LINK_INVALID');
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash, passwordChangedAt: now, awaitingPassword: false },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      const action = purpose === 'invite' ? 'account.invite_accepted' : 'account.password_reset';
      await tx.auditLog.create({
        data: { companyId, actorId: userId, action, entityType: 'account', entityId: userId },
      });
    });
    await this.limiter.reset(throttleKeys.signInEmail(link.user.email));
  }

  /** The token sits after "#": browsers never send that part, so it stays out of server logs and referrers. */
  private linkTo(purpose: LinkPurpose, token: string): string {
    return `${new URL(PAGE[purpose], this.environment.WEB_APP_URL).href}#${token}`;
  }
}
