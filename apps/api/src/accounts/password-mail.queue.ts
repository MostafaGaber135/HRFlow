// BullMQ queue for account e-mails, so a slow mail server never holds up a request. A task carries only a user id:
// the worker creates the secret link itself, so no usable token is ever stored in Redis.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PasswordLinkService } from './password-link.service.js';
import type { LinkPurpose } from './password-mail.js';

const QUEUE_NAME = 'account-mail';
const TASK_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

export interface PasswordMailTask {
  /** Null when the address is unknown: the task is queued all the same, so both cases take equally long. */
  userId: string | null;
  purpose: LinkPurpose;
}

@Injectable()
export class PasswordMailQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PasswordMailQueue.name);
  private readonly prefix: string;
  private readonly queue: Queue<PasswordMailTask>;
  private worker: Worker<PasswordMailTask> | undefined;

  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly links: PasswordLinkService,
  ) {
    this.prefix = `hrflow:${environment.NODE_ENV}`;
    this.queue = new Queue(QUEUE_NAME, {
      connection: { url: environment.REDIS_URL },
      prefix: this.prefix,
    });
    this.queue.on('error', this.onError);
  }

  onApplicationBootstrap(): void {
    if (this.environment.JOBS_ENABLED) this.startWorker();
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue.close();
  }

  startWorker(): void {
    this.worker = new Worker<PasswordMailTask>(
      QUEUE_NAME,
      async ({ data }) => {
        if (data.userId) await this.links.send(data.userId, data.purpose);
      },
      {
        connection: { url: this.environment.REDIS_URL, maxRetriesPerRequest: null },
        prefix: this.prefix,
      },
    );
    this.worker.on('error', this.onError);
    this.worker.on('failed', (task, error) => {
      this.logger.error(`Account mail for user ${task?.data.userId ?? '-'}: ${error.message}`);
    });
  }

  async add(task: PasswordMailTask): Promise<void> {
    await this.queue.add('send', task, TASK_OPTIONS);
  }

  private readonly onError = (error: Error): void => {
    this.logger.error(`Queue connection: ${error.message}`);
  };
}
