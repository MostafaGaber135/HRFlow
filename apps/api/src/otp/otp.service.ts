// One-time codes: asking for one, making it, checking it. The code exists only in the e-mail; the database keeps an
// HMAC bound to purpose, address and challenge, and Redis counts how often an address or a network asks.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  OTP_LENGTH,
  OTP_LIFETIME_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_SECONDS,
  type Locale,
  type OtpChallenge as OtpChallengeView,
  type OtpCheckInput,
  type OtpMailState,
  type StepUpAction,
} from '@hrflow/shared';
import { digestOf } from '../auth/token-hash.js';
import { ApiException } from '../common/api-exception.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PrismaService } from '../database/prisma.service.js';
import type { OtpChallenge, OtpPurpose } from '../generated/prisma/client.js';
import { RateLimiter, type RateDecision, type RateRule } from '../security/rate-limiter.js';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';

const MINUTE_IN_SECONDS = 60;
const HOUR_IN_SECONDS = 60 * MINUTE_IN_SECONDS;
const MILLISECONDS = 1000;
const LIFETIME_MILLISECONDS = OTP_LIFETIME_MINUTES * MINUTE_IN_SECONDS * MILLISECONDS;
/** A page left open can still ask for another code for this long. */
const CHALLENGE_LIFETIME_MILLISECONDS = 24 * HOUR_IN_SECONDS * MILLISECONDS;
/** How long one question about the code mail may wait for the queue, and how often it looks. */
const MAIL_WAIT_MILLISECONDS = 20 * MILLISECONDS;
const MAIL_CHECK_MILLISECONDS = 300;
const CODE_RANGE = 10 ** OTP_LENGTH;
/** Separates this key from other uses of the same server secret. */
const KEY_LABEL = 'hrflow:otp:v1';

export const OTP_RATE_RULES = {
  resend: { limit: 1, windowSeconds: OTP_RESEND_SECONDS },
  sendsPerEmail: { limit: 5, windowSeconds: HOUR_IN_SECONDS },
  /** A whole office shares one address. */
  sendsPerIp: { limit: 30, windowSeconds: HOUR_IN_SECONDS },
  checksPerIp: { limit: 60, windowSeconds: 15 * MINUTE_IN_SECONDS },
} as const satisfies Record<string, RateRule>;

export const otpThrottleKeys = {
  /** Step-up codes wait per action: signing other devices out, then changing the password, is not a resend. */
  resend: (purpose: OtpPurpose, email: string, action?: string | null) =>
    `otp:resend:${purpose}${action ? `:${action}` : ''}:${digestOf(email)}`,
  /** Step-up codes have an hourly count of their own: a forgotten-password code does not use it up, or the reverse. */
  email: (purpose: OtpPurpose, email: string) =>
    `otp:email:${purpose === 'step_up' ? 'step_up:' : ''}${digestOf(email)}`,
  ip: (ip: string) => `otp:ip:${ip}`,
  checks: (ip: string) => `otp:check:ip:${ip}`,
};

export interface OtpRequest {
  purpose: OtpPurpose;
  email: string;
  locale: Locale;
  /** Left out when the address has no account: the challenge looks the same but no code is ever made. */
  userId?: string;
  registrationId?: string;
  /** For step_up: the one change the code will allow. */
  stepUpAction?: StepUpAction;
}

function assertAllowed({ allowed, retryAfterSeconds }: RateDecision): void {
  if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
    @Inject(ENVIRONMENT) environment: Pick<Environment, 'JWT_ACCESS_SECRET'>,
  ) {
    this.key = createHmac('sha256', environment.JWT_ACCESS_SECRET).update(KEY_LABEL).digest();
  }

  /** Opens a challenge within the limits. The mail worker then makes the code, so none waits in a queue. */
  async open(request: OtpRequest, clientIp: string): Promise<OtpChallengeView> {
    await this.assertMaySend(request.purpose, request.email, clientIp, request.stepUpAction);
    const { id } = await this.prisma.otpChallenge.create({
      data: { ...request, expiresAt: new Date(Date.now() + LIFETIME_MILLISECONDS) },
      select: { id: true },
    });
    return { challengeId: id, resendInSeconds: OTP_RESEND_SECONDS };
  }

  /** The same challenge again: its next code replaces the last one. */
  async reopen(challengeId: string, clientIp: string): Promise<OtpChallengeView> {
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        id: challengeId,
        consumedAt: null,
        createdAt: { gt: new Date(Date.now() - CHALLENGE_LIFETIME_MILLISECONDS) },
      },
    });
    if (!challenge) throw new ApiException('OTP_EXPIRED');
    await this.assertMaySend(challenge.purpose, challenge.email, clientIp, challenge.stepUpAction);
    await this.prisma.otpChallenge.update({
      where: { id: challengeId },
      data: { mailSentAt: null, mailFailedAt: null },
    });
    return { challengeId, resendInSeconds: OTP_RESEND_SECONDS };
  }

  /** Records what happened to the mail with the latest code; a later success clears a failure. */
  async markMail(challengeId: string, outcome: 'sent' | 'failed'): Promise<void> {
    const now = new Date();
    await this.prisma.otpChallenge.updateMany({
      where: { id: challengeId },
      data: outcome === 'sent' ? { mailSentAt: now, mailFailedAt: null } : { mailFailedAt: now },
    });
  }

  /**
   * Reads the state and changes nothing, so asking again is harmless. While the mail is still in the queue the answer
   * waits for it, so the code screen asks once instead of every two seconds.
   */
  async mailState(challengeId: string, clientIp: string): Promise<OtpMailState> {
    const { allowed, retryAfterSeconds } = await this.limiter.hit(
      throttleKeys.codeMailIp(clientIp),
      AUTH_RATE_RULES.codeMailChecksPerIp,
    );
    if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
    const deadline = Date.now() + MAIL_WAIT_MILLISECONDS;
    let state = await this.readMailState(challengeId);
    if (state === 'finished') throw new ApiException('OTP_EXPIRED');
    while (state === 'pending' && Date.now() < deadline) {
      await delay(MAIL_CHECK_MILLISECONDS, undefined, { ref: false });
      state = await this.readMailState(challengeId);
    }
    // The code was used while we waited, so it did arrive.
    return { mail: state === 'finished' ? 'sent' : state };
  }

  private async readMailState(challengeId: string): Promise<OtpMailState['mail'] | 'finished'> {
    const challenge = await this.prisma.otpChallenge.findUnique({
      where: { id: challengeId },
      select: { mailSentAt: true, mailFailedAt: true, consumedAt: true },
    });
    if (!challenge || challenge.consumedAt) return 'finished';
    if (challenge.mailSentAt) return 'sent';
    return challenge.mailFailedAt ? 'failed' : 'pending';
  }

  /** Makes a fresh code for a challenge and returns it once, for the mail. Null when it was used meanwhile. */
  async issueCode(challengeId: string): Promise<{ challenge: OtpChallenge; code: string } | null> {
    const challenge = await this.prisma.otpChallenge.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.consumedAt) return null;
    const code = String(randomInt(CODE_RANGE)).padStart(OTP_LENGTH, '0');
    const issued = await this.prisma.otpChallenge.updateMany({
      where: { id: challengeId, consumedAt: null },
      data: {
        codeHash: this.hashOf(challenge, code),
        attempts: 0,
        expiresAt: new Date(Date.now() + LIFETIME_MILLISECONDS),
      },
    });
    if (issued.count === 0) return null;
    await this.audit(challenge, 'account.otp_sent');
    return { challenge, code };
  }

  /** Spends a correct code, once. Addresses without an account get the same answers as wrong codes do. */
  async check(
    { challengeId, code }: OtpCheckInput,
    purposes: readonly OtpPurpose[],
    clientIp: string,
  ): Promise<OtpChallenge> {
    assertAllowed(
      await this.limiter.hit(otpThrottleKeys.checks(clientIp), OTP_RATE_RULES.checksPerIp),
    );
    const challenge = await this.prisma.otpChallenge.findUnique({ where: { id: challengeId } });
    // A finished sign-up takes its challenge with it, so "unknown" means used or expired.
    if (!challenge) throw new ApiException('OTP_EXPIRED');
    if (!purposes.includes(challenge.purpose)) throw new ApiException('OTP_INVALID');
    const open = { id: challengeId, consumedAt: null, expiresAt: { gt: new Date() } };
    if (challenge.consumedAt || challenge.expiresAt <= new Date())
      throw new ApiException('OTP_EXPIRED');
    const counted = await this.prisma.otpChallenge.updateMany({
      where: { ...open, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (counted.count === 0) throw new ApiException('OTP_LOCKED');
    if (!this.matches(challenge, code)) {
      this.auditLater(challenge, 'account.otp_failed');
      const last = challenge.attempts + 1 >= OTP_MAX_ATTEMPTS;
      throw new ApiException(last ? 'OTP_LOCKED' : 'OTP_INVALID');
    }
    const spent = await this.prisma.otpChallenge.updateMany({
      where: { ...open, codeHash: challenge.codeHash },
      data: { consumedAt: new Date() },
    });
    if (spent.count === 0) throw new ApiException('OTP_EXPIRED');
    await this.audit(challenge, 'account.otp_verified');
    return challenge;
  }

  /** Spends every open code of a person, so none sent before a reset or a lock-out works afterwards. */
  async cancelOpen(userId: string, now = new Date()): Promise<void> {
    await this.prisma.otpChallenge.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: now },
    });
  }

  /** Forgets finished challenges and sign-ups nobody confirmed, with their password hashes. */
  async purgeExpired(): Promise<void> {
    const now = new Date();
    await this.prisma.pendingRegistration.deleteMany({ where: { expiresAt: { lt: now } } });
    await this.prisma.otpChallenge.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - CHALLENGE_LIFETIME_MILLISECONDS) } },
    });
  }

  private async assertMaySend(
    purpose: OtpPurpose,
    email: string,
    clientIp: string,
    action?: string | null,
  ): Promise<void> {
    assertAllowed(await this.limiter.hit(otpThrottleKeys.ip(clientIp), OTP_RATE_RULES.sendsPerIp));
    const resendKey = otpThrottleKeys.resend(purpose, email, action);
    assertAllowed(await this.limiter.hit(resendKey, OTP_RATE_RULES.resend));
    assertAllowed(
      await this.limiter.hit(otpThrottleKeys.email(purpose, email), OTP_RATE_RULES.sendsPerEmail),
    );
  }

  private hashOf({ id, purpose, email }: OtpChallenge, code: string): string {
    return createHmac('sha256', this.key)
      .update([purpose, email, id, code].join('|'))
      .digest('hex');
  }

  /** Always compares two digests of equal length, also when no code was ever made. */
  private matches(challenge: OtpChallenge, code: string): boolean {
    const expected = Buffer.from(challenge.codeHash ?? this.hashOf(challenge, 'none'), 'hex');
    return timingSafeEqual(expected, Buffer.from(this.hashOf(challenge, code), 'hex'));
  }

  /** Not awaited, so a wrong code takes equally long with and without an account. */
  private auditLater(challenge: OtpChallenge, action: string): void {
    this.audit(challenge, action).catch((error: unknown) => {
      this.logger.error(`Audit entry ${action} was not written: ${String(error)}`);
    });
  }

  private async audit({ userId, purpose }: OtpChallenge, action: string): Promise<void> {
    if (!userId) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { companyId: true },
    });
    if (!user) return;
    await this.prisma.auditLog.create({
      data: {
        companyId: user.companyId,
        actorId: userId,
        action,
        entityType: 'account',
        entityId: userId,
        after: { purpose },
      },
    });
  }
}
