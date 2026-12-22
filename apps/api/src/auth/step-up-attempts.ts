// Counts failed tries at one sensitive change, wrong passwords and wrong codes together: five in 15 minutes per person
// and change. Right answers are never counted, so careful people do not run into the limit.
import { Injectable } from '@nestjs/common';
import type { ApiErrorCode, StepUpAction } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';

const FAILURES: readonly ApiErrorCode[] = ['WRONG_PASSWORD', 'OTP_INVALID', 'OTP_LOCKED'];

@Injectable()
export class StepUpAttempts {
  constructor(private readonly limiter: RateLimiter) {}

  /** Runs one check. It is counted before it runs, so guesses sent at the same moment cannot slip past the limit. */
  async run<T>(userId: string, action: StepUpAction, check: () => Promise<T>): Promise<T> {
    const key = throttleKeys.stepUpFailures(userId, action);
    const decision = await this.limiter.hit(key, AUTH_RATE_RULES.stepUpFailuresPerAction);
    if (!decision.allowed)
      throw new ApiException('RATE_LIMITED', undefined, decision.retryAfterSeconds);
    try {
      const result = await check();
      await this.limiter.forgive(key);
      return result;
    } catch (error) {
      const failed = error instanceof ApiException && FAILURES.includes(error.code);
      if (!failed) await this.limiter.forgive(key);
      throw error;
    }
  }

  /** The person proved both the password and the mailbox: earlier slips no longer matter. */
  async passed(userId: string, action: StepUpAction): Promise<void> {
    await this.limiter.reset(throttleKeys.stepUpFailures(userId, action));
  }
}
