// Sign-in with one generic failure for a wrong email or password (no enumeration); only the right password of a
// deactivated account learns that it is deactivated. Per-IP rate limits and a per-email lock apply to unknown emails too.
import { Injectable } from '@nestjs/common';
import type { Locale, OtpChallenge, SignInInput } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { DemoPolicy } from '../demo/demo-policy.js';
import type { User } from '../generated/prisma/client.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';
import { PasswordHasher } from './password-hasher.js';
import { RegistrationService } from './registration.service.js';
import { SessionService, type StartedSession } from './session.service.js';

export interface SignInOrigin {
  clientIp: string;
  device: string | null;
  /** Saved as the person's own when they have none yet. */
  locale: Locale;
}

@Injectable()
export class SignInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly sessions: SessionService,
    private readonly registrations: RegistrationService,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
    private readonly demo: DemoPolicy,
  ) {}

  /** A session, or a challenge when the password is right but the address was never confirmed. */
  async signIn(
    input: SignInInput,
    { clientIp, device, locale }: SignInOrigin,
  ): Promise<StartedSession | OtpChallenge> {
    const { email, password, remember } = input;
    await this.guardAgainstFlooding(email, clientIp);
    // No password opens a shared demo account; the answer is the one for an unknown address.
    const user = this.demo.isDemoAccount(email)
      ? null
      : await this.prisma.user.findUnique({ where: { email } });
    const registration = await this.prisma.pendingRegistration.findFirst({
      where: { email, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    // Both are checked every time. Otherwise somebody could sign up with a stranger's address and then learn from
    // signing in with the same password whether the address already has an account.
    const opensAccount = await this.hasher.verifyOrBurn(user?.passwordHash, password);
    const opensSignUp = await this.hasher.verifyOrBurn(registration?.passwordHash, password);
    if (opensAccount && user) {
      await this.limiter.reset(throttleKeys.signInEmail(email));
      if (user.status !== 'active') throw new ApiException('ACCOUNT_DEACTIVATED');
      return this.enter(user, { remember, clientIp, device, locale });
    }
    if (!opensSignUp || !registration) return this.failAttempt(email, clientIp);
    await this.limiter.reset(throttleKeys.signInEmail(email));
    return this.registrations.sendCode(registration, clientIp);
  }

  private async enter(
    account: User,
    { remember, clientIp, device, locale }: SignInOrigin & { remember: boolean },
  ): Promise<StartedSession | OtpChallenge> {
    if (!account.emailVerifiedAt) return this.startVerification(account, locale, clientIp);
    // Only somebody with the right password learns this, and the owner chose it with "This wasn't me".
    if (account.passwordResetRequired) throw new ApiException('PASSWORD_RESET_REQUIRED');
    const { id: userId, companyId } = account;
    if (!account.locale) await this.prisma.user.update({ where: { id: userId }, data: { locale } });
    return this.sessions.start({ userId, companyId }, { persistent: remember, device });
  }

  private async startVerification(
    { id: userId, email }: User,
    locale: Locale,
    clientIp: string,
  ): Promise<OtpChallenge> {
    const request = { purpose: 'verify_email' as const, email, locale, userId };
    const challenge = await this.otp.open(request, clientIp);
    await this.mails.add({ kind: 'otp', challengeId: challenge.challengeId });
    return challenge;
  }

  private async guardAgainstFlooding(email: string, clientIp: string): Promise<void> {
    const perIp = await this.limiter.hit(
      throttleKeys.signInIp(clientIp),
      AUTH_RATE_RULES.signInPerIp,
    );
    const failures = await this.limiter.isBlocked(
      throttleKeys.signInFailuresIp(clientIp),
      AUTH_RATE_RULES.signInFailuresPerIp,
    );
    for (const { allowed, retryAfterSeconds } of [perIp, failures])
      if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
    const lock = await this.limiter.isBlocked(
      throttleKeys.signInEmail(email),
      AUTH_RATE_RULES.signInFailuresPerEmail,
    );
    if (!lock.allowed) throw new ApiException('ACCOUNT_LOCKED', undefined, lock.retryAfterSeconds);
  }

  private async failAttempt(email: string, clientIp: string): Promise<never> {
    await this.limiter.hit(
      throttleKeys.signInFailuresIp(clientIp),
      AUTH_RATE_RULES.signInFailuresPerIp,
    );
    const failures = await this.limiter.hit(
      throttleKeys.signInEmail(email),
      AUTH_RATE_RULES.signInFailuresPerEmail,
    );
    if (!failures.allowed) {
      throw new ApiException('ACCOUNT_LOCKED', undefined, failures.retryAfterSeconds);
    }
    throw new ApiException('INVALID_CREDENTIALS');
  }
}
