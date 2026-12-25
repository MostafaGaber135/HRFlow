// Gets the demo ready after the server has started: a visitor never waits for the port, and /api/demo says when the
// sample company is there. A failure is tried again a few times; until then the data from before stays in use.
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { setTimeout as wait } from 'node:timers/promises';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { DemoPolicy } from './demo-policy.js';
import { DemoResetService } from './demo-reset.service.js';

export const PREPARATION_ATTEMPTS = 5;
const FIRST_WAIT_MILLISECONDS = 5_000;
/** The hourly timer is often overdue when a sleeping server wakes up, right after its own reset. */
const FRESH_MILLISECONDS = 10 * 60_000;

@Injectable()
export class DemoPreparationService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DemoPreparationService.name);
  private readonly stopping = new AbortController();
  private running: Promise<void> | undefined;
  private finishedAt = -Infinity;

  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly demo: DemoPolicy,
    private readonly data: DemoResetService,
  ) {}

  /** Not awaited: the server answers first. */
  onApplicationBootstrap(): void {
    if (this.demo.isOn && this.environment.JOBS_ENABLED) void this.prepare();
  }

  onApplicationShutdown(): void {
    this.stopping.abort();
  }

  /** For the hourly job: joins a reset that is running, and skips one right after another. */
  async resetUnlessFresh(): Promise<void> {
    if (!this.running && performance.now() - this.finishedAt < FRESH_MILLISECONDS) return;
    await this.reset();
  }

  /** Never rejects: the log says what went wrong and what visitors see meanwhile. */
  async prepare(firstWait = FIRST_WAIT_MILLISECONDS): Promise<void> {
    for (let attempt = 1; attempt <= PREPARATION_ATTEMPTS; attempt += 1) {
      try {
        await this.reset();
        this.logger.log('The demo data is ready.');
        return;
      } catch (error) {
        if (this.stopping.signal.aborted) return;
        await this.report(error, attempt);
        if (attempt < PREPARATION_ATTEMPTS && !(await this.pause(firstWait * 2 ** (attempt - 1))))
          return;
      }
    }
  }

  private reset(): Promise<void> {
    this.running ??= this.data
      .reset()
      .then(() => {
        this.finishedAt = performance.now();
      })
      .finally(() => {
        this.running = undefined;
      });
    return this.running;
  }

  private async report(error: unknown, attempt: number): Promise<void> {
    const reason = error instanceof Error ? error.message : 'unknown error';
    const exists = await this.demo.isReady().catch(() => false);
    const state = exists
      ? 'could not be put back; the old data stays in use'
      : 'could not be created; the demo is not offered yet';
    const next =
      attempt < PREPARATION_ATTEMPTS ? 'Trying again soon' : 'Giving up until the next start';
    this.logger.error(
      `The demo data ${state} (attempt ${String(attempt)} of ${String(PREPARATION_ATTEMPTS)}): ${reason}. ${next}.`,
    );
  }

  /** False when the server is stopping. */
  private async pause(milliseconds: number): Promise<boolean> {
    try {
      await wait(milliseconds, undefined, { signal: this.stopping.signal, ref: false });
      return true;
    } catch {
      return false;
    }
  }
}
