// Fixed-window counters for brute-force protection, shared by every API instance through Redis.
// limiter.hit('sign-in:ip:1.2.3.4', RULE) counts one attempt; it reports whether the caller is over the limit.
import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from './redis.provider.js';

export interface RateRule {
  /** Attempts allowed inside one window. */
  limit: number;
  windowSeconds: number;
}

export interface RateDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiterStore {
  /** Adds one to the key and returns the new count and the seconds left in its window. */
  increment(key: string, windowSeconds: number): Promise<{ count: number; secondsLeft: number }>;
  peek(key: string): Promise<{ count: number; secondsLeft: number }>;
  reset(key: string): Promise<void>;
}

const KEY_PREFIX = 'hrflow:rate:';

@Injectable()
export class RedisRateLimiterStore implements RateLimiterStore {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async increment(key: string, windowSeconds: number) {
    const fullKey = KEY_PREFIX + key;
    const [[, count], [, ttl]] = (await this.redis.multi().incr(fullKey).ttl(fullKey).exec()) as [
      [null, number],
      [null, number],
    ];
    if (ttl < 0) await this.redis.expire(fullKey, windowSeconds);
    return { count, secondsLeft: ttl < 0 ? windowSeconds : ttl };
  }

  async peek(key: string) {
    const fullKey = KEY_PREFIX + key;
    const [count, ttl] = await Promise.all([this.redis.get(fullKey), this.redis.ttl(fullKey)]);
    return { count: Number(count ?? 0), secondsLeft: Math.max(ttl, 0) };
  }

  async reset(key: string) {
    await this.redis.del(KEY_PREFIX + key);
  }
}

export const RATE_LIMITER_STORE = Symbol('RATE_LIMITER_STORE');

@Injectable()
export class RateLimiter {
  constructor(@Inject(RATE_LIMITER_STORE) private readonly store: RateLimiterStore) {}

  async hit(key: string, rule: RateRule): Promise<RateDecision> {
    const { count, secondsLeft } = await this.store.increment(key, rule.windowSeconds);
    return { allowed: count <= rule.limit, retryAfterSeconds: secondsLeft };
  }

  /** Checks without counting, e.g. "is this email locked?" before verifying a password. */
  async isBlocked(key: string, rule: RateRule): Promise<RateDecision> {
    const { count, secondsLeft } = await this.store.peek(key);
    return { allowed: count < rule.limit, retryAfterSeconds: secondsLeft };
  }

  async reset(key: string): Promise<void> {
    await this.store.reset(key);
  }
}
