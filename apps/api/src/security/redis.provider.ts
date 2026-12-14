// Shared Redis connection (rate limits now, BullMQ queues in Phase 7), closed on shutdown.
// Inject with @Inject(REDIS) private readonly redis: Redis.
import { Inject, Injectable, type OnApplicationShutdown, type Provider } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

export const REDIS = Symbol('REDIS');

export const redisProvider: Provider = {
  provide: REDIS,
  inject: [ENVIRONMENT],
  useFactory: (environment: Environment) =>
    new Redis(environment.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 2 }),
};

@Injectable()
export class RedisShutdown implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit();
  }
}
