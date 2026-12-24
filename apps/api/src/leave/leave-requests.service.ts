// Reading leave requests and talking about them: form options, My requests, one request's detail, comments and
// the attachment download. Every lookup is filtered by what the caller may see, so a foreign id is "not found".
import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import {
  LEAVE_LIST_LIMIT,
  isoDateInTimeZone,
  type LeaveCommentInput,
  type LeaveFormOptions,
  type LeaveListQuery,
  type LeaveRequestDetail,
  type LeaveRequestList,
  type Locale,
} from '@hrflow/shared';
import { loadAttendancePolicy } from '../attendance/attendance-policy.js';
import { toIsoDate } from '../attendance/day-status.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { SAMPLE_FILE_NAME } from '../demo/data/sample-data.js';
import { sampleMedicalReport } from '../demo/data/sample-file.js';
import { isDemoRequest, requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { AttachmentStorage } from './attachment-storage.js';
import { loadBalanceImpact } from './leave-balances.js';
import { visibleTo } from './leave-access.js';
import { loadApproverRoute, toApprover } from './leave-approver.js';
import {
  currentLeaveYear,
  loadLeavePerson,
  loadLeaveSetup,
  loadWarnings,
  loadYearPicture,
} from './leave-account.js';
import { loadDayCounter } from './leave-days.js';
import {
  LEAVE_ACTION_PREFIX,
  LEAVE_ENTITY,
  markNoticesRead,
  notifyAboutLeave,
  recordLeaveEvents,
} from './leave-events.js';
import {
  DETAIL_SELECT,
  HISTORY_SELECT,
  SUMMARY_SELECT,
  isRejectionReason,
  mayDeleteComment,
  toDetail,
  toSummary,
} from './leave-mapper.js';

export interface AttachmentDownload {
  name: string;
  mimeType: string;
  stream: Readable;
}

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly storage: AttachmentStorage,
  ) {}

  async formOptions(actor: AuthenticatedUser): Promise<LeaveFormOptions> {
    const db = this.tenant.db;
    const [{ timeZone, calendar }, setup, person, company, route] = await Promise.all([
      loadAttendancePolicy(db),
      loadLeaveSetup(db),
      loadLeavePerson(db, actor.id),
      db.company.findFirstOrThrow({ select: { attachmentsAllowed: true } }),
      loadApproverRoute(db, actor.id),
    ]);
    const today = isoDateInTimeZone(this.clock.now(), timeZone);
    const year = currentLeaveYear(setup, today);
    const [current, next] = await Promise.all([
      loadYearPicture(db, actor.id, setup, person, year),
      loadYearPicture(db, actor.id, setup, person, year + 1),
    ]);
    return {
      today,
      calendar: {
        workingWeekdays: [...calendar.workingWeekdays],
        holidays: [...calendar.holidays],
      },
      policy: setup.policy,
      joinedOn: person.joinedOn,
      gender: person.gender,
      annual: { ...next.account.ledger, years: [...next.account.ledger.years] },
      balances: [current, next].flatMap((picture) =>
        picture.balances.map((balance) => ({ ...balance, year: picture.year })),
      ),
      usage: { ...current.usage, casualDays: [...current.usage.casualDays] },
      warnings: await loadWarnings(db, actor.id, current),
      toSettle: current.account.account.toSettle,
      approver: toApprover(route),
      attachmentsAllowed: company.attachmentsAllowed,
    };
  }

  async list(actor: AuthenticatedUser, query: LeaveListQuery): Promise<LeaveRequestList> {
    const where = { userId: actor.id, ...(query.status ? { status: query.status } : {}) };
    const [rows, total] = await Promise.all([
      this.tenant.db.leaveRequest.findMany({
        where,
        select: SUMMARY_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LEAVE_LIST_LIMIT,
      }),
      this.tenant.db.leaveRequest.count({ where }),
    ]);
    return { items: rows.map(toSummary), total };
  }

  async detail(actor: AuthenticatedUser, id: string): Promise<LeaveRequestDetail> {
    const row = await this.tenant.db.leaveRequest.findFirst({
      where: { id, AND: [visibleTo(actor)] },
      select: DETAIL_SELECT,
    });
    if (!row) throw new ApiException('NOT_FOUND');
    // Opening a request is reading its notices.
    await markNoticesRead(this.tenant.db, { requestId: id, at: new Date(), recipientId: actor.id });
    const history = await this.tenant.db.auditLog.findMany({
      where: {
        entityType: LEAVE_ENTITY,
        entityId: id,
        action: { startsWith: LEAVE_ACTION_PREFIX },
      },
      orderBy: { createdAt: 'desc' },
      select: HISTORY_SELECT,
    });
    const own = row.userId === actor.id;
    const undecided = row.status === 'draft' || row.status === 'pending';
    const viewer = {
      canDecide: !own && row.status === 'pending',
      canSubmit: own && row.status === 'draft' && actor.permissions.has('lv.req'),
      canWithdraw: own && row.status === 'pending' && actor.permissions.has('lv.req'),
    };
    const stored = toDetail(row, history, viewer, actor);
    // Not decided yet: the days as approving it now would count them.
    const count = undecided ? await loadDayCounter(this.tenant.db) : null;
    const detail = count ? { ...stored, years: count(stored.type, stored) } : stored;
    const [balanceImpact, route] = await Promise.all([
      loadBalanceImpact(this.tenant.db, row.userId, detail),
      undecided ? loadApproverRoute(this.tenant.db, row.userId) : null,
    ]);
    return { ...detail, balanceImpact, approver: route ? toApprover(route) : null };
  }

  async comment(actor: AuthenticatedUser, id: string, input: LeaveCommentInput): Promise<void> {
    const now = this.clock.now();
    await this.tenant.db.$transaction(async (tx) => {
      const request = await tx.leaveRequest.findFirst({
        where: { id, AND: [visibleTo(actor)] },
        select: { userId: true, code: true, status: true },
      });
      if (!request) throw new ApiException('NOT_FOUND');
      await tx.requestComment.create({
        data: {
          companyId: requireCompanyId(),
          requestId: id,
          authorId: actor.id,
          body: input.body,
          createdAt: now,
        },
      });
      const entry = { event: 'commented', before: request.status, after: request.status } as const;
      await recordLeaveEvents(tx, actor.id, id, now, [entry]);
      if (request.status === 'draft') return;
      // The other side hears about it: the owner when a reviewer writes, the reviewers when the owner does.
      const own = request.userId === actor.id;
      await notifyAboutLeave(tx, {
        recipientIds: own ? (await loadApproverRoute(tx, actor.id)).ids : [request.userId],
        messageKey: 'leave.commented',
        params: { actorId: actor.id, requestCode: request.code },
        tone: 'info',
        requestId: id,
        at: now,
      });
    });
  }

  /** Hides a comment for good: the row stays, with who deleted it and when, and the history says so. */
  async deleteComment(actor: AuthenticatedUser, id: string, commentId: string): Promise<void> {
    const now = this.clock.now();
    await this.tenant.db.$transaction(async (tx) => {
      const comment = await tx.requestComment.findFirst({
        where: { id: commentId, deletedAt: null, request: { id, AND: [visibleTo(actor)] } },
        select: {
          createdAt: true,
          author: { select: { id: true } },
          request: {
            select: { status: true, decidedAt: true, decidedBy: { select: { id: true } } },
          },
        },
      });
      if (!comment) throw new ApiException('NOT_FOUND');
      const { request } = comment;
      if (!mayDeleteComment(actor, comment.author.id)) throw new ApiException('FORBIDDEN');
      if (isRejectionReason(request, comment)) throw new ApiException('REJECTION_REASON_KEPT');
      const { count } = await tx.requestComment.updateMany({
        where: { id: commentId, deletedAt: null },
        data: { deletedAt: now, deletedById: actor.id },
      });
      if (count === 0) throw new ApiException('NOT_FOUND');
      await recordLeaveEvents(tx, actor.id, id, now, [
        { event: 'comment_deleted', before: request.status, after: request.status },
      ]);
    });
  }

  /** `locale` matters in the public demo only: its files are samples, written in the language on screen. */
  async attachment(
    actor: AuthenticatedUser,
    id: string,
    locale: Locale,
  ): Promise<AttachmentDownload> {
    const row = await this.tenant.db.leaveRequest.findFirst({
      where: { id, AND: [visibleTo(actor)] },
      select: {
        attachmentStorageKey: true,
        attachmentOriginalName: true,
        attachmentMimeType: true,
        ...{ code: true, startDate: true, endDate: true },
        user: { select: { nameAr: true, nameEn: true } },
      },
    });
    if (!row?.attachmentStorageKey || !row.attachmentMimeType) throw new ApiException('NOT_FOUND');
    if (isDemoRequest()) {
      const sample = await sampleMedicalReport({
        language: locale,
        name: { ar: row.user.nameAr, en: row.user.nameEn },
        requestCode: row.code,
        from: toIsoDate(row.startDate),
        to: toIsoDate(row.endDate),
      });
      return {
        name: SAMPLE_FILE_NAME[locale],
        mimeType: row.attachmentMimeType,
        stream: Readable.from([sample]),
      };
    }
    return {
      name: row.attachmentOriginalName ?? 'attachment',
      mimeType: row.attachmentMimeType,
      stream: await this.storage.open(row.attachmentStorageKey),
    };
  }
}
