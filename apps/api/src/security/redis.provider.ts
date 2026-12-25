// Shared Redis connection for rate limits (BullMQ opens its own), closed on shutdown.
// Inject with @Inject(REDIS) private readonly redis: Redis | null; null only in a demo without Redis.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type Provider,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { describeConnectionError } from '../common/connection-error.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

export const REDIS = Symbol('REDIS');

export const redisProvider: Provider = {
  provide: REDIS,
  inject: [ENVIRONMENT],
  useFactory: (environment: Environment) => {
    if (!environment.REDIS_URL) return null;
    const logger = new Logger('Redis');
    const redis = new Redis(environment.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 2 });
    return redis.on('error', (error) => {
      logger.error(describeConnectionError(error));
    });
  },
};

@Injectable()
export class RedisShutdown implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis | null) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis?.quit();
  }
}
