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
  /** Takes one back from a window that is still open. */
  decrement(key: string): Promise<void>;
  reset(key: string): Promise<void>;
}

const KEY_PREFIX = 'hrflow:rate:';
/** In one step, so a window that ends in between is not brought back without an end. */
const DECREMENT_IF_OPEN =
  "if redis.call('EXISTS', KEYS[1]) == 1 then redis.call('DECR', KEYS[1]) end";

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

  async decrement(key: string) {
    await this.redis.eval(DECREMENT_IF_OPEN, 1, KEY_PREFIX + key);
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

  /** Forgets one `hit`, for limits that count failures only: counting first keeps parallel guesses in line. */
  async forgive(key: string): Promise<void> {
    await this.store.decrement(key);
  }

  async reset(key: string): Promise<void> {
    await this.store.reset(key);
  }
}
