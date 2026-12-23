// Approves pending requests that nobody can decide, such as those sent before HRFlow did this on sending. Changes to
// people and roles move their requests at once (leave-routing.ts); this is the safety net.
import { Injectable } from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { withLeaveRouting } from '../leave/leave-routing.js';
import { MailQueue } from '../mail/mail.queue.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { minutes, type CompanyJob } from './company-job.js';

const CHECK_EVERY_MINUTES = 60;

@Injectable()
export class LeaveRoutingJob implements CompanyJob {
  readonly name = 'leave-routing';
  readonly everyMilliseconds = minutes(CHECK_EVERY_MINUTES);

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly mails: MailQueue,
  ) {}

  async run(): Promise<void> {
    const { mails } = await this.tenant.db.$transaction((tx) =>
      withLeaveRouting(tx, this.clock.now(), () => Promise.resolve()),
    );
    await this.mails.addQuietly(mails);
  }
}
