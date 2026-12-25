// In-process RateLimiterStore for tests and for the public demo without Redis. Every other server uses RedisRateLimiterStore.
// Pass a clock function to move time forward in tests.
import type { RateLimiterStore } from './rate-limiter.js';

const MILLISECONDS_PER_SECOND = 1000;

export class MemoryRateLimiterStore implements RateLimiterStore {
  private readonly windows = new Map<string, { count: number; endsAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  private live(key: string) {
    const window = this.windows.get(key);
    if (window && window.endsAt > this.now()) return window;
    this.windows.delete(key);
    return undefined;
  }

  private secondsLeft(endsAt: number): number {
    return Math.ceil((endsAt - this.now()) / MILLISECONDS_PER_SECOND);
  }

  increment(key: string, windowSeconds: number) {
    const window = this.live(key) ?? {
      count: 0,
      endsAt: this.now() + windowSeconds * MILLISECONDS_PER_SECOND,
    };
    window.count += 1;
    this.windows.set(key, window);
    return Promise.resolve({ count: window.count, secondsLeft: this.secondsLeft(window.endsAt) });
  }

  peek(key: string) {
    const window = this.live(key);
    return Promise.resolve({
      count: window?.count ?? 0,
      secondsLeft: window ? this.secondsLeft(window.endsAt) : 0,
    });
  }

  decrement(key: string) {
    const window = this.live(key);
    if (window) window.count -= 1;
    return Promise.resolve();
  }

  reset(key: string) {
    this.windows.delete(key);
    return Promise.resolve();
  }
}
