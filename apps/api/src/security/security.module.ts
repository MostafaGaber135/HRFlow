// Global security services: the Redis connection and the RateLimiter used by auth endpoints.
// A demo without Redis counts in memory, each process by itself; so do tests, which override RATE_LIMITER_STORE.
import { Global, Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { MemoryRateLimiterStore } from './memory-rate-limiter.store.js';
import { RATE_LIMITER_STORE, RateLimiter, RedisRateLimiterStore } from './rate-limiter.js';
import { REDIS, redisProvider, RedisShutdown } from './redis.provider.js';

@Global()
@Module({
  providers: [
    redisProvider,
    RedisShutdown,
    {
      provide: RATE_LIMITER_STORE,
      inject: [REDIS],
      useFactory: (redis: Redis | null) =>
        redis ? new RedisRateLimiterStore(redis) : new MemoryRateLimiterStore(),
    },
    RateLimiter,
  ],
  exports: [RateLimiter, redisProvider],
})
export class SecurityModule {}
