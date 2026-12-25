// Background jobs on BullMQ. Redis holds one timer per job; when it fires, one task per company is queued, and the
// worker runs it inside that company's tenant context. Several API servers can share the queue safely.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, QueueEvents, Worker, type Job } from 'bullmq';
import { describeConnectionError } from '../common/connection-error.js';
import { ENVIRONMENT, redisUrlOf, type Environment } from '../config/environment.js';
import { PrismaService } from '../database/prisma.service.js';
import { runWithRequestContext } from '../tenancy/request-context.js';
import { CheckInReminderJob } from './check-in-reminder.job.js';
import type { CompanyJob } from './company-job.js';
import { DemoResetJob } from './demo-reset.job.js';
import { LeaveRemindersJob } from './leave-reminders.job.js';
import { LeaveRoutingJob } from './leave-routing.job.js';
import { MonthlyReportJob } from './monthly-report.job.js';

const QUEUE_NAME = 'company-jobs';
/** Jobs that no longer exist; their timers are removed at start. "leave-carry-over" gave way to the three-year
 *  leave account (Law 14 of 2025, Art. 125). */
const RETIRED_JOBS = ['leave-carry-over'];
const WORKER_CONCURRENCY = 4;
/** Finished and failed tasks are removed: their names are reused, and failures are in the log. */
const TASK_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

interface TaskData {
  /** Missing on the timer's own task, which only queues one task per company. */
  companyId?: string;
}

@Injectable()
export class JobsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(JobsService.name);
  private readonly jobs: readonly CompanyJob[];
  private queue: Queue<TaskData> | undefined;
  private worker: Worker<TaskData> | undefined;

  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly prisma: PrismaService,
    reminder: CheckInReminderJob,
    monthlyReport: MonthlyReportJob,
    leaveRouting: LeaveRoutingJob,
    leaveReminders: LeaveRemindersJob,
    demoReset: DemoResetJob,
  ) {
    this.jobs = [reminder, monthlyReport, leaveRouting, leaveReminders, demoReset];
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.environment.JOBS_ENABLED) return;
    const queue = this.start();
    for (const name of RETIRED_JOBS) await queue.removeJobScheduler(name);
    for (const { name, everyMilliseconds } of this.jobs)
      await queue.upsertJobScheduler(
        name,
        { every: everyMilliseconds },
        { name, data: {}, opts: TASK_OPTIONS },
      );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  /**
   * Opens the queue and its worker without timers; tests and `pnpm jobs:run` use it to run single tasks. Keys carry
   * the prefix, so tests, a development server and the tool on one Redis never take each other's tasks.
   */
  start(prefix = `hrflow:${this.environment.NODE_ENV}`): Queue<TaskData> {
    const connection = { url: redisUrlOf(this.environment) };
    const onError = (error: Error) => {
      this.logger.error(`Queue connection: ${describeConnectionError(error)}`);
    };
    this.queue = new Queue(QUEUE_NAME, { connection, prefix });
    this.queue.on('error', onError);
    this.worker = new Worker<TaskData>(QUEUE_NAME, (task) => this.process(task), {
      connection: { ...connection, maxRetriesPerRequest: null },
      prefix,
      concurrency: WORKER_CONCURRENCY,
    });
    this.worker.on('error', onError);
    this.worker.on('failed', (task, error) => {
      const company = task?.data.companyId ?? 'all companies';
      this.logger.error(`Job ${task?.name ?? 'unknown'} for ${company} failed: ${error.message}`);
    });
    return this.queue;
  }

  async enqueue(name: string, companyIds: readonly string[]): Promise<void> {
    await this.queue?.addBulk(
      companyIds.map((companyId) => ({
        name,
        data: { companyId },
        // One waiting task per company and job: a slow queue does not pile up repeats.
        opts: { ...TASK_OPTIONS, jobId: `${name}_${companyId}` },
      })),
    );
  }

  /** Queues one job for one company and resolves when the worker has finished it (rejects when it failed). */
  async runAndWait(name: string, companyId: string): Promise<void> {
    if (!this.queue) throw new Error('Call start() first');
    const events = new QueueEvents(QUEUE_NAME, {
      connection: { url: redisUrlOf(this.environment) },
      prefix: this.queue.opts.prefix,
    });
    try {
      await events.waitUntilReady();
      const task = await this.queue.add(name, { companyId }, TASK_OPTIONS);
      await task.waitUntilFinished(events);
    } finally {
      await events.close();
    }
  }

  private async process({ name, data: { companyId } }: Job<TaskData>): Promise<void> {
    const job = this.jobs.find((candidate) => candidate.name === name);
    if (!job) throw new Error(`Unknown job ${name}`);
    if (companyId) {
      await runWithRequestContext({ companyId }, () => job.run());
      return;
    }
    const companies = await this.prisma.company.findMany({ select: { id: true } });
    await this.enqueue(
      name,
      companies.map((company) => company.id),
    );
  }
}
