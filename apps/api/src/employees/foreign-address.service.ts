// An admin adding an address that has an account in another company must not learn that it does (BUG-F2). The answer
// looks like any success, nobody is added, and the address's owner is told that somebody tried. The attempt is kept
// in the audit table under an action the activity log never shows, because showing it would give the answer away.
import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { digestOf } from '../auth/token-hash.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import { RateLimiter } from '../security/rate-limiter.js';

/** Never listed to anybody in the app; see INTERNAL_AUDIT_ACTIONS. */
export const FOREIGN_ADDRESS_ACTION = 'employee.address_in_other_company';

/** A free address for the rehearsal insert, which is always rolled back; .invalid can never receive mail. */
export const rehearsalAddress = () => `${randomUUID()}@rehearsal.invalid`;

/** Thrown inside a transaction to undo it while keeping what it would have answered. */
export class Rehearsed<Result> extends Error {
  constructor(readonly result: Result) {
    super('Rehearsal: rolled back on purpose');
  }
}

@Injectable()
export class ForeignAddressService {
  private readonly logger = new Logger(ForeignAddressService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
    private readonly mails: MailQueue,
  ) {}

  /** One more invite by this admin and from this address of the network; throws when there were too many. */
  async countInvite(actor: AuthenticatedUser, clientIp: string): Promise<void> {
    const hits = await Promise.all([
      this.limiter.hit(throttleKeys.invitesByAdmin(actor.id), AUTH_RATE_RULES.invitesPerAdmin),
      this.limiter.hit(throttleKeys.invitesByIp(clientIp), AUTH_RATE_RULES.invitesPerIp),
    ]);
    const waits = hits.filter((hit) => !hit.allowed).map((hit) => hit.retryAfterSeconds);
    if (waits.length > 0) throw new ApiException('RATE_LIMITED', undefined, Math.max(...waits));
  }

  /** The person with this address in another company than the actor's. Looks across companies on purpose. */
  async holderElsewhere(actor: AuthenticatedUser, email: string): Promise<string | null> {
    const holder = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, companyId: true },
    });
    return holder && holder.companyId !== actor.companyId ? holder.id : null;
  }

  async report(actor: AuthenticatedUser, holderId: string, email: string): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        ...{ companyId: actor.companyId, actorId: actor.id, entityId: actor.id },
        ...{ action: FOREIGN_ADDRESS_ACTION, entityType: 'employee' },
        // The hash is enough to compare attempts; the address itself belongs to another company's person.
        after: { addressHash: digestOf(email) },
      },
    });
    this.logger.warn('An admin tried to add an address that has an account in another company');
    const notice = await this.limiter.hit(
      throttleKeys.addAttemptNotice(holderId),
      AUTH_RATE_RULES.addAttemptNoticesPerUser,
    );
    if (notice.allowed)
      await this.mails.addQuietly([{ kind: 'account', type: 'addAttempt', userId: holderId }]);
  }
}
