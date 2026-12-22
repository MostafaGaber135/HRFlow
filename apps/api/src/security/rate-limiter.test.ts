import { describe, expect, it } from 'vitest';
import { MemoryRateLimiterStore } from './memory-rate-limiter.store.js';
import { RateLimiter } from './rate-limiter.js';

const RULE = { limit: 3, windowSeconds: 60 };

function limiterWithClock() {
  let now = 0;
  const limiter = new RateLimiter(new MemoryRateLimiterStore(() => now));
  return { limiter, advanceSeconds: (seconds: number) => (now += seconds * 1000) };
}

describe('RateLimiter', () => {
  it('allows attempts up to the limit and blocks the next one', async () => {
    const { limiter } = limiterWithClock();
    for (let attempt = 0; attempt < RULE.limit; attempt += 1) {
      expect((await limiter.hit('k', RULE)).allowed).toBe(true);
    }
    expect(await limiter.hit('k', RULE)).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it('opens again once the window has passed', async () => {
    const { limiter, advanceSeconds } = limiterWithClock();
    for (let attempt = 0; attempt <= RULE.limit; attempt += 1) await limiter.hit('k', RULE);
    advanceSeconds(RULE.windowSeconds);
    expect((await limiter.hit('k', RULE)).allowed).toBe(true);
  });

  it('reports a key as blocked without counting a new attempt', async () => {
    const { limiter } = limiterWithClock();
    for (let attempt = 0; attempt < RULE.limit; attempt += 1) await limiter.hit('k', RULE);
    expect((await limiter.isBlocked('k', RULE)).allowed).toBe(false);
    await limiter.reset('k');
    expect((await limiter.isBlocked('k', RULE)).allowed).toBe(true);
  });

  it('forgives a counted attempt, but only while its window is open', async () => {
    const { limiter, advanceSeconds } = limiterWithClock();
    for (let attempt = 0; attempt < RULE.limit; attempt += 1) await limiter.hit('k', RULE);
    await limiter.forgive('k');
    expect((await limiter.hit('k', RULE)).allowed).toBe(true);
    advanceSeconds(RULE.windowSeconds);
    await limiter.forgive('k');
    for (let attempt = 0; attempt < RULE.limit; attempt += 1) await limiter.hit('k', RULE);
    expect((await limiter.hit('k', RULE)).allowed).toBe(false);
  });
});
