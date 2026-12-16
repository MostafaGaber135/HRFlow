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
import { describeConnectionError } from '../common/connection-error.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PasswordLinkService } from './password-link.service.js';
import type { LinkPurpose } from './password-mail.js';

export const MAIL_QUEUE_NAME = 'account-mail';
const TASK_OPTIONS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

/** Keeps tests, end-to-end runs and a development server on one Redis out of each other's queues. */
export function mailQueuePrefix({ NODE_ENV }: Pick<Environment, 'NODE_ENV'>): string {
  return `hrflow:${NODE_ENV}`;
}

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
    this.prefix = mailQueuePrefix(environment);
    this.queue = new Queue(MAIL_QUEUE_NAME, {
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
    this.worker = new Worker<PasswordMailTask>(MAIL_QUEUE_NAME, ({ data }) => this.process(data), {
      connection: { url: this.environment.REDIS_URL, maxRetriesPerRequest: null },
      prefix: this.prefix,
    });
    this.worker.on('error', this.onError);
    this.worker.on('failed', (task, error) => {
      const attempt = `attempt ${String(task?.attemptsMade ?? 0)} of ${String(TASK_OPTIONS.attempts)}`;
      this.logger.error(
        `The ${task?.data.purpose ?? ''} mail for user ${task?.data.userId ?? '-'} was not sent (${attempt}): ${describeConnectionError(error)}`,
      );
    });
  }

  async add(task: PasswordMailTask): Promise<void> {
    await this.queue.add('send', task, TASK_OPTIONS);
  }

  /** Logs the outcome by user id, never by address. */
  private async process({ userId, purpose }: PasswordMailTask): Promise<void> {
    if (!userId) return;
    const sent = await this.links.send(userId, purpose);
    if (sent) this.logger.log(`Sent the ${purpose} mail for user ${userId}`);
    else this.logger.warn(`No ${purpose} mail for user ${userId}: the account is not active`);
  }

  private readonly onError = (error: Error): void => {
    this.logger.error(`Queue connection: ${describeConnectionError(error)}`);
  };
}
