// Taking a request back: discarding a draft, which removes it and its file, and withdrawing a pending request, which
// keeps it as cancelled and tells whoever was going to decide it (BUG-E3, BUG-K2).
import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { MailQueue } from '../mail/mail.queue.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { AttachmentStorage } from './attachment-storage.js';
import { loadApproverRoute } from './leave-approver.js';
import { lockPerson } from './leave-checks.js';
import { findOwnDraft } from './leave-drafts.js';
import {
  LEAVE_ACTION_PREFIX,
  LEAVE_ENTITY,
  markNoticesRead,
  notifyAboutLeave,
  recordLeaveEvents,
  REVIEW_NOTICES,
} from './leave-events.js';

@Injectable()
export class LeaveWithdrawalService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly storage: AttachmentStorage,
    private readonly mails: MailQueue,
  ) {}

  async discard(actor: AuthenticatedUser, id: string): Promise<void> {
    const file = await this.tenant.db.$transaction(async (tx) => {
      await lockPerson(tx, actor.id);
      const draft = await findOwnDraft(tx, actor.id, id);
      await tx.leaveRequest.deleteMany({ where: { id, status: 'draft' } });
      await tx.auditLog.create({
        data: {
          companyId: requireCompanyId(),
          actorId: actor.id,
          action: `${LEAVE_ACTION_PREFIX}discarded`,
          entityType: LEAVE_ENTITY,
          entityId: id,
          before: { status: 'draft' },
          createdAt: this.clock.now(),
        },
      });
      return draft.attachmentStorageKey;
    });
    if (file) await this.storage.remove(file);
  }

  /** Only while it is pending: a decision that came first wins, and the owner is told the request changed. */
  async withdraw(actor: AuthenticatedUser, id: string): Promise<void> {
    const now = this.clock.now();
    const mails = await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      const request = await tx.leaveRequest.findFirst({
        where: { id, userId: actor.id },
        select: { code: true, leaveType: { select: { key: true } } },
      });
      if (!request) throw new ApiException('NOT_FOUND');
      const changed = await tx.leaveRequest.updateMany({
        where: { id, status: 'pending' },
        data: { status: 'cancelled' },
      });
      if (changed.count === 0) throw new ApiException('REQUEST_STATE_CHANGED');
      await recordLeaveEvents(tx, actor.id, id, now, [
        { event: 'withdrawn', before: 'pending', after: 'cancelled' },
      ]);
      // Nothing left to review, so the earlier notice stops counting.
      await markNoticesRead(tx, { requestId: id, at: now, messageKeys: REVIEW_NOTICES });
      const { ids } = await loadApproverRoute(tx, actor.id);
      return notifyAboutLeave(tx, {
        recipientIds: ids,
        messageKey: 'leave.withdrawn',
        params: {
          actorId: actor.id,
          leaveType: request.leaveType.key,
          requestCode: request.code,
        },
        tone: 'info',
        requestId: id,
        at: now,
      });
    });
    await this.mails.addQuietly(mails);
  }
}
