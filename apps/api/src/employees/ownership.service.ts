// "Transfer ownership": the owner makes another active Company Admin the owner and stays an admin. It needs the
// owner's password and a code from their mailbox (step-up), is audited, and both people get an e-mail.
import { Injectable } from '@nestjs/common';
import { LOCKED_ROLE_KEY, type StepUpProof } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { StepUpService } from '../auth/step-up.service.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { MailQueue } from '../mail/mail.queue.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';

/** Who can become the owner: an admin who can sign in today. */
const ELIGIBLE = {
  isOwner: false,
  status: 'active',
  awaitingPassword: false,
  role: { key: LOCKED_ROLE_KEY },
} as const;

@Injectable()
export class OwnershipService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly stepUp: StepUpService,
    private readonly mails: MailQueue,
    private readonly clock: Clock,
  ) {}

  async transfer(
    actor: AuthenticatedUser,
    targetId: string,
    proof: StepUpProof,
    clientIp: string,
  ): Promise<void> {
    await this.assertPossible(actor, targetId);
    await this.stepUp.verify(actor, 'transfer_ownership', proof, clientIp);
    await this.tenant.db.$transaction((tx) => this.handOver(tx, actor.id, targetId));
    const at = this.clock.now().toISOString();
    await this.mails.addQuietly([
      { kind: 'account', type: 'ownershipChanged', userId: targetId, otherUserId: actor.id, at },
      { kind: 'account', type: 'ownershipChanged', userId: actor.id, otherUserId: targetId, at },
    ]);
  }

  /** Checked before the code is spent, so a refusal does not cost the owner a new code. */
  private async assertPossible(actor: AuthenticatedUser, targetId: string): Promise<void> {
    const owner = await this.tenant.db.user.count({ where: { id: actor.id, isOwner: true } });
    if (owner === 0) throw new ApiException('FORBIDDEN');
    const target = await this.tenant.db.user.findFirst({
      where: { id: targetId },
      select: { id: true },
    });
    if (!target) throw new ApiException('NOT_FOUND');
    const eligible = await this.tenant.db.user.count({ where: { id: targetId, ...ELIGIBLE } });
    if (eligible === 0) throw new ApiException('NEW_OWNER_NOT_ADMIN');
  }

  /** Both conditions are part of the writes, so a change made meanwhile undoes the whole transfer. */
  private async handOver(tx: TenantTransaction, from: string, to: string): Promise<void> {
    const released = await tx.user.updateMany({
      where: { id: from, isOwner: true },
      data: { isOwner: false },
    });
    if (released.count !== 1) throw new ApiException('FORBIDDEN');
    const received = await tx.user.updateMany({
      where: { id: to, ...ELIGIBLE },
      data: { isOwner: true },
    });
    if (received.count !== 1) throw new ApiException('NEW_OWNER_NOT_ADMIN');
    const companyId = requireCompanyId();
    await tx.auditLog.create({
      data: {
        ...{ companyId, actorId: from, entityId: companyId },
        action: 'company.ownership_transferred',
        entityType: 'company',
        before: { ownerId: from },
        after: { ownerId: to },
      },
    });
  }
}
