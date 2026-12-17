// Invites of people an admin added: (re)starting one with a fresh expiry, "Resend invite" and "Cancel invite".
// Every new invite ends the older link and codes; cancelling removes the person, who never signed in.
import { Inject, Injectable } from '@nestjs/common';
import type { EmployeeRow } from '@hrflow/shared';
import { inviteExpiry, restartInvite } from '../accounts/invite-links.js';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { MailQueue } from '../mail/mail.queue.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { auditEmployee } from './employee-audit.js';

@Injectable()
export class EmployeeInvites {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly mails: MailQueue,
    private readonly limiter: RateLimiter,
    @Inject(ENVIRONMENT) private readonly environment: Pick<Environment, 'INVITE_TTL_DAYS'>,
  ) {}

  /** When a new invite made now would stop working. */
  expiry(): Date {
    return inviteExpiry(this.environment.INVITE_TTL_DAYS);
  }

  /**
   * Sends a new invite if the person is still invited (after an address change or reactivation). The change
   * is already saved, so a mail queue problem is only logged; an admin can resend.
   */
  async startIfWaiting(id: string): Promise<void> {
    const waiting = await this.tenant.db.user.count({
      where: { id, status: 'active', awaitingPassword: true },
    });
    if (waiting === 0) return;
    await this.tenant.db.$transaction((tx) => restartInvite(tx, id, this.expiry()));
    await this.mails.addQuietly([{ kind: 'account', type: 'invite', userId: id }]);
  }

  async resend(employee: EmployeeRow, actor: AuthenticatedUser): Promise<void> {
    if (employee.status !== 'invited') throw new ApiException('NOT_FOUND');
    const sent = await this.limiter.hit(
      throttleKeys.adminLink(employee.id),
      AUTH_RATE_RULES.adminLinksPerUser,
    );
    if (!sent.allowed) throw new ApiException('RATE_LIMITED', undefined, sent.retryAfterSeconds);
    const expiresAt = this.expiry();
    await this.tenant.db.$transaction(async (tx) => {
      await restartInvite(tx, employee.id, expiresAt);
      await auditEmployee(tx, {
        ...{ actorId: actor.id, action: 'employee.invite_sent', entityId: employee.id },
        ...{ before: null, after: { email: employee.email, expiresAt: expiresAt.toISOString() } },
      });
    });
    await this.mails.add({ kind: 'account', type: 'invite', userId: employee.id });
  }

  /** Only someone who never accepted can be removed: they have no attendance, requests or sign-ins. */
  async cancel(employee: EmployeeRow, actor: AuthenticatedUser): Promise<void> {
    if (employee.status !== 'invited') throw new ApiException('NOT_FOUND');
    await this.tenant.db.$transaction(async (tx) => {
      const removed = await tx.user.deleteMany({
        where: { id: employee.id, awaitingPassword: true },
      });
      if (removed.count === 0) throw new ApiException('NOT_FOUND');
      await auditEmployee(tx, {
        ...{ actorId: actor.id, action: 'employee.invite_cancelled', entityId: employee.id },
        ...{ before: { name: employee.name, email: employee.email }, after: { removed: true } },
      });
    });
  }
}
