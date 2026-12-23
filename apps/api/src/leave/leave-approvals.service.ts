// The reviewer's side of leave: the pending queue, its count for the sidebar, and the decision. Somebody with lv.all
// sees every pending request and may step in, but only counts those that wait for them (leave-approver.ts). A decision, the
// balance it charges, the comment, the history and the notification all commit together or not at all.
import { Injectable } from '@nestjs/common';
import {
  LEAVE_CATALOGUE,
  LEAVE_LIST_LIMIT,
  leaveTypeKeySchema,
  type PendingApprovals,
  type PendingCount,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { MailQueue } from '../mail/mail.queue.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { reviewableBy, visibleTo } from './leave-access.js';
import { chargeAnnual } from './leave-account.js';
import { loadApproverRoutes, toApprover } from './leave-approver.js';
import { lockPerson } from './leave-checks.js';
import {
  markNoticesRead,
  notifyAboutLeave,
  recordLeaveEvents,
  type LeaveEventEntry,
} from './leave-events.js';
import { APPROVAL_SELECT, toApproval, toIsoDate } from './leave-mapper.js';

export interface LeaveDecision {
  outcome: 'approved' | 'rejected';
  comment: string;
}

const DECIDED_SELECT = {
  code: true,
  userId: true,
  startDate: true,
  workingDays: true,
  leaveType: { select: { key: true } },
} as const;

@Injectable()
export class LeaveApprovalsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly mails: MailQueue,
  ) {}

  async pending(actor: AuthenticatedUser): Promise<PendingApprovals> {
    const where = { AND: [reviewableBy(actor), { status: 'pending' as const }] };
    const [rows, total] = await Promise.all([
      this.tenant.db.leaveRequest.findMany({
        where,
        select: APPROVAL_SELECT,
        orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
        take: LEAVE_LIST_LIMIT,
      }),
      this.tenant.db.leaveRequest.count({ where }),
    ]);
    const routes = await loadApproverRoutes(this.tenant.db, [
      ...new Set(rows.map((row) => row.user.id)),
    ]);
    const items = rows.flatMap((row) => {
      const route = routes.get(row.user.id);
      return route ? [toApproval(row, toApprover(route), route.ids.includes(actor.id))] : [];
    });
    return { items, total };
  }

  async pendingCount(actor: AuthenticatedUser): Promise<PendingCount> {
    const waiting = await this.tenant.db.leaveRequest.findMany({
      where: { AND: [reviewableBy(actor), { status: 'pending' }] },
      select: { userId: true },
    });
    const routes = await loadApproverRoutes(this.tenant.db, [
      ...new Set(waiting.map((request) => request.userId)),
    ]);
    return {
      pending: waiting.filter(({ userId }) => routes.get(userId)?.ids.includes(actor.id)).length,
    };
  }

  async decide(actor: AuthenticatedUser, id: string, decision: LeaveDecision): Promise<void> {
    const now = this.clock.now();
    const approved = decision.outcome === 'approved';
    const mails = await this.tenant.db.$transaction(async (tx) => {
      const request = await tx.leaveRequest.findFirst({
        where: { id, AND: [visibleTo(actor)] },
        select: DECIDED_SELECT,
      });
      if (!request) throw new ApiException('NOT_FOUND');
      if (request.userId === actor.id) throw new ApiException('FORBIDDEN');
      const changed = await tx.leaveRequest.updateMany({
        where: { id, status: 'pending' },
        data: { status: decision.outcome, decidedById: actor.id, decidedAt: now },
      });
      if (changed.count === 0) throw new ApiException('REQUEST_STATE_CHANGED');
      const { userId, leaveType, workingDays: days } = request;
      const fromAnnual =
        LEAVE_CATALOGUE[leaveTypeKeySchema.parse(leaveType.key)].source === 'annual';
      if (approved && fromAnnual) {
        await lockPerson(tx, userId);
        await chargeAnnual(tx, userId, toIsoDate(request.startDate), days);
      }
      await this.record(tx, actor, id, decision, now);
      // Handled: the other reviewers' "waiting for review" notice is no longer news.
      await markNoticesRead(tx, { requestId: id, at: now, messageKeys: ['leave.submitted'] });
      return notifyAboutLeave(tx, {
        recipientIds: [userId],
        messageKey: approved ? 'leave.approved' : 'leave.rejected',
        params: { leaveType: leaveType.key, requestCode: request.code },
        tone: approved ? 'success' : 'danger',
        requestId: id,
        at: now,
      });
    });
    await this.mails.addQuietly(mails);
  }

  private async record(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    requestId: string,
    { outcome, comment }: LeaveDecision,
    at: Date,
  ): Promise<void> {
    const events: LeaveEventEntry[] = [{ event: outcome, before: 'pending', after: outcome }];
    if (comment) {
      events.push({ event: 'commented', before: outcome, after: outcome });
      await tx.requestComment.create({
        data: {
          companyId: requireCompanyId(),
          requestId,
          authorId: actor.id,
          body: comment,
          createdAt: at,
        },
      });
    }
    await recordLeaveEvents(tx, actor.id, requestId, at, events);
  }
}
