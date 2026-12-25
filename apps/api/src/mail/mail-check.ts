// Says at startup whether account e-mail can work: Redis holds its queue and SMTP delivers it. A problem is logged,
// not fatal: people must still be able to sign in and check in while mail is down. `pnpm mail:test` uses it too.
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { describeConnectionError, hostOf } from '../common/connection-error.js';
import { ENVIRONMENT, redisUrlOf, type Environment } from '../config/environment.js';
import { REDIS } from '../security/redis.provider.js';
import { mailServerUrl } from './mail-guard.js';
import { MailTransport } from './mail-transport.js';

const START_HINT = 'On your own computer, start it with "pnpm db:up".';

interface Pingable {
  ping(): Promise<string>;
}

@Injectable()
export class MailCheck implements OnModuleInit {
  private readonly logger = new Logger(MailCheck.name);

  constructor(
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    @Inject(REDIS) private readonly redis: Pingable | null,
    private readonly mail: MailTransport,
  ) {}

  /** Not awaited: a mail server that does not answer must not hold up the start. */
  onModuleInit(): void {
    void this.report();
  }

  async report(): Promise<void> {
    if (this.environment.MAIL_MODE === 'off') {
      this.logger.log(
        'MAIL_MODE is off: no e-mail is sent; sign-up and password reset are closed.',
      );
      return;
    }
    const problems = await this.findProblems();
    for (const problem of problems) this.logger.error(problem);
    if (!this.environment.JOBS_ENABLED)
      this.logger.warn(
        'JOBS_ENABLED is false: this server queues e-mails (codes, invites, notices) but does not send them.',
      );
    else if (problems.length === 0)
      this.logger.log(
        `Account mail is ready (${this.environment.MAIL_MODE} at ${hostOf(mailServerUrl(this.environment))})`,
      );
  }

  /** One sentence per service that cannot be reached; empty when mail can be sent. */
  async findProblems(): Promise<string[]> {
    const REDIS_URL = redisUrlOf(this.environment);
    const SMTP_URL = mailServerUrl(this.environment);
    const results = await Promise.all([
      this.problemWith(
        this.redis?.ping() ?? Promise.resolve(),
        `The mail queue (Redis at ${hostOf(REDIS_URL)}) cannot be reached`,
      ),
      this.problemWith(
        this.mail.verify(),
        `The mail server (SMTP at ${hostOf(SMTP_URL)}) does not accept mail`,
      ),
    ]);
    return results.filter((problem) => problem !== undefined);
  }

  private async problemWith(check: Promise<unknown>, what: string): Promise<string | undefined> {
    try {
      await check;
      return undefined;
    } catch (error) {
      const reason = describeConnectionError(error).replace(/\.+$/, '');
      return `${what}, so codes, invites and other e-mails will not arrive: ${reason}. ${START_HINT}`;
    }
  }
}
