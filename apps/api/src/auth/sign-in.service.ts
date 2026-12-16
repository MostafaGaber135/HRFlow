// Sign-in with one generic failure for wrong email, wrong password or inactive account (no enumeration),
// per-IP rate limits and a per-email lock after repeated failures, applied to unknown emails too.
import { Injectable } from '@nestjs/common';
import type { SignInInput } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';
import { PasswordHasher } from './password-hasher.js';
import { SessionService, type StartedSession } from './session.service.js';

@Injectable()
export class SignInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly limiter: RateLimiter,
    private readonly sessions: SessionService,
  ) {}

  async signIn(input: SignInInput, clientIp: string): Promise<StartedSession> {
    await this.guardAgainstFlooding(input.email, clientIp);
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, companyId: true, passwordHash: true, status: true },
    });
    const passwordMatches = await this.hasher.verifyOrBurn(user?.passwordHash, input.password);
    if (!user || !passwordMatches || user.status !== 'active') {
      return this.failAttempt(input.email, clientIp);
    }
    await this.limiter.reset(throttleKeys.signInEmail(input.email));
    return this.sessions.start({ userId: user.id, companyId: user.companyId }, input.remember);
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
