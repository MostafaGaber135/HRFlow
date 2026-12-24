// The reviewer's side of leave: the pending queue, its count for the sidebar, and the decision. Somebody with lv.all
// sees every pending request and may step in, but only counts those that wait for them (leave-approver.ts). A decision, the
// balance it charges, the comment, the history and the notification all commit together or not at all.
import { Injectable } from '@nestjs/common';
import {
  LEAVE_LIST_LIMIT,
  leaveTypeKeySchema,
  type BalanceImpact,
  type PendingApprovals,
  type PendingCount,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { MailQueue } from '../mail/mail.queue.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { reviewableBy, visibleTo } from './leave-access.js';
import { loadApproverRoutes, toApprover } from './leave-approver.js';
import { loadBalanceImpacts } from './leave-balances.js';
import { lockPerson } from './leave-checks.js';
import { chargeApproved } from './leave-days.js';
import {
  markNoticesRead,
  notifyAboutLeave,
  recordLeaveEvents,
  REVIEW_NOTICES,
  type LeaveEventEntry,
} from './leave-events.js';
import { APPROVAL_SELECT, toApproval, type ApprovalRow } from './leave-mapper.js';

export interface LeaveDecision {
  outcome: 'approved' | 'rejected';
  comment: string;
}

const DECIDED_SELECT = {
  id: true,
  code: true,
  userId: true,
  startDate: true,
  endDate: true,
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
    const impacts = await this.impactsOf(rows);
    const items = rows.flatMap((row) => {
      const route = routes.get(row.user.id);
      if (!route) return [];
      const impact = impacts.get(row.id) ?? [];
      return [toApproval(row, toApprover(route), route.ids.includes(actor.id), impact)];
    });
    return { items, total };
  }

  /** What approving each request does to its person's balance; each person's account is read once. */
  private async impactsOf(rows: readonly ApprovalRow[]): Promise<Map<string, BalanceImpact[]>> {
    const impacts = new Map<string, BalanceImpact[]>();
    for (const userId of new Set(rows.map((row) => row.user.id))) {
      const own = rows.filter((row) => row.user.id === userId);
      const requests = own.map(({ leaveType, status, years }) => ({
        type: leaveTypeKeySchema.parse(leaveType.key),
        status,
        years,
      }));
      const loaded = await loadBalanceImpacts(this.tenant.db, userId, requests);
      own.forEach((row, index) => impacts.set(row.id, loaded[index] ?? []));
    }
    return impacts;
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
      // The calendar may not change between counting the days and charging them.
      await lockCompany(tx);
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
      const { userId, leaveType } = request;
      if (approved) {
        await lockPerson(tx, userId);
        await chargeApproved(tx, request);
      }
      await this.record(tx, actor, id, decision, now);
      // Handled: the other reviewers' "waiting for review" notice is no longer news.
      await markNoticesRead(tx, { requestId: id, at: now, messageKeys: REVIEW_NOTICES });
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
