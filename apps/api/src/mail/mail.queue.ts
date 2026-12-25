// The queue every e-mail goes through, so a slow mail server never holds up a request and a failed send is tried
// again. Tasks name the message and the person only (mail-task.ts); the worker does the rest (mail-sender.ts).
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { describeConnectionError } from '../common/connection-error.js';
import { ENVIRONMENT, redisUrlOf, type Environment } from '../config/environment.js';
import { MailSender } from './mail-sender.js';
import type { MailTask } from './mail-task.js';

export const MAIL_QUEUE_NAME = 'account-mail';
const PURGE_EVERY_MILLISECONDS = 60 * 60 * 1000;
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

/** Mail servers put the recipient in their errors ("550 <name@domain> rejected"); the log keeps the rest. */
export function withoutAddresses(text: string): string {
  return text.replace(/[^\s<>"'(),;:@]+@[^\s<>"'(),;:]+/g, '[address]');
}

/** What the log may say about a task: ids, never addresses. */
function describe(task: MailTask | undefined): string {
  if (!task) return 'unknown mail';
  if (task.kind === 'account') return `${task.type} mail for user ${task.userId}`;
  if (task.kind === 'otp') return `code mail for challenge ${task.challengeId}`;
  if (task.kind === 'notification') return `mail for notification ${task.notificationId}`;
  return task.kind;
}

@Injectable()
export class MailQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MailQueue.name);
  private readonly prefix: string;
  /** Missing in a demo without Redis, which sends no mail either. */
  private readonly queue: Queue<MailTask> | undefined;
  private worker: Worker<MailTask> | undefined;

  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly sender: MailSender,
  ) {
    this.prefix = mailQueuePrefix(environment);
    if (!environment.REDIS_URL) return;
    this.queue = new Queue(MAIL_QUEUE_NAME, {
      connection: { url: environment.REDIS_URL },
      prefix: this.prefix,
    });
    this.queue.on('error', this.onError);
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.environment.JOBS_ENABLED) return;
    this.startWorker();
    const purge = { name: 'purge', data: { kind: 'purge' as const }, opts: TASK_OPTIONS };
    await this.queue?.upsertJobScheduler('purge', { every: PURGE_EVERY_MILLISECONDS }, purge);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  startWorker(): void {
    this.worker = new Worker<MailTask>(MAIL_QUEUE_NAME, ({ data }) => this.process(data), {
      connection: { url: redisUrlOf(this.environment), maxRetriesPerRequest: null },
      prefix: this.prefix,
    });
    this.worker.on('error', this.onError);
    this.worker.on('failed', (job, error) => {
      const attempt = `attempt ${String(job?.attemptsMade ?? 0)} of ${String(TASK_OPTIONS.attempts)}`;
      this.logger.error(
        `The ${describe(job?.data)} was not sent (${attempt}): ${withoutAddresses(describeConnectionError(error))}`,
      );
      if (job?.data.kind === 'otp') void this.recordFailedCode(job.data.challengeId);
    });
  }

  async add(task: MailTask): Promise<void> {
    if (this.isOff) return;
    await this.queue?.add('send', task, TASK_OPTIONS);
  }

  /** For mails that only accompany something already done: a queue problem is logged and nothing else fails. */
  async addQuietly(tasks: readonly MailTask[]): Promise<void> {
    if (tasks.length === 0 || this.isOff) return;
    try {
      await this.queue?.addBulk(tasks.map((data) => ({ name: 'send', data, opts: TASK_OPTIONS })));
    } catch (error) {
      this.logger.error(
        `Not queued: ${tasks.map(describe).join(', ')} (${describeConnectionError(error)})`,
      );
    }
  }

  /** MAIL_MODE=off, the public demo without a mail server: nothing is queued, so nothing waits to fail. */
  private get isOff(): boolean {
    return this.environment.MAIL_MODE === 'off';
  }

  private async process(task: MailTask): Promise<void> {
    const sent = await this.sender.process(task);
    if (task.kind === 'check' || task.kind === 'purge') return;
    if (sent) this.logger.log(`Sent the ${describe(task)}`);
    else this.logger.warn(`No ${describe(task)}: there is nobody to send it to`);
  }

  /** The person waits for this code: the screen says the mail failed while the queue keeps trying. */
  private async recordFailedCode(challengeId: string): Promise<void> {
    try {
      await this.sender.recordFailedCode(challengeId);
    } catch (error) {
      this.logger.error(`Could not record a failed code mail: ${describeConnectionError(error)}`);
    }
  }

  private readonly onError = (error: Error): void => {
    this.logger.error(`Queue connection: ${describeConnectionError(error)}`);
  };
}
