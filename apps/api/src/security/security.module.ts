// Global security services: the Redis connection and the RateLimiter used by auth endpoints.
// Tests override RATE_LIMITER_STORE with MemoryRateLimiterStore when Redis is not wanted.
import { Global, Module } from '@nestjs/common';
import { RATE_LIMITER_STORE, RateLimiter, RedisRateLimiterStore } from './rate-limiter.js';
import { redisProvider, RedisShutdown } from './redis.provider.js';

@Global()
@Module({
  providers: [
    redisProvider,
    RedisShutdown,
    { provide: RATE_LIMITER_STORE, useClass: RedisRateLimiterStore },
    RateLimiter,
  ],
  exports: [RateLimiter, redisProvider],
})
export class SecurityModule {}
