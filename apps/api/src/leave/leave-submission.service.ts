// Creating and submitting leave requests. Every rule is checked inside one transaction that first locks the
// person's row; days and balances are worked out here and never taken from the browser.
import { Injectable } from '@nestjs/common';
import { leaveTypeKeySchema, type LeaveRequestInput, type LeaveTypeKey } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import type { MailTask } from '../mail/mail-task.js';
import { MailQueue } from '../mail/mail.queue.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { checkAttachment, type UploadedAttachment } from './attachment-file.js';
import { AttachmentStorage } from './attachment-storage.js';
import {
  asDbDate,
  checkDocument,
  checkOverlap,
  checkRequest,
  fileAllowed,
  lockPerson,
} from './leave-checks.js';
import { loadApproverRoute } from './leave-approver.js';
import { notifyAboutLeave, recordLeaveEvents, type LeaveEventEntry } from './leave-events.js';
import { toIsoDate } from './leave-mapper.js';
import { approveAutomatically } from './leave-routing.js';

/** Columns describing a stored file, as LeaveRequest keeps them. */
interface AttachmentColumns {
  attachmentStorageKey: string;
  attachmentOriginalName: string;
  attachmentMimeType: string;
  attachmentSizeBytes: number;
}

interface NewRequest {
  input: LeaveRequestInput;
  leaveTypeId: string;
  workingDays: number;
  attachment: AttachmentColumns | undefined;
  now: Date;
}

const DRAFT_SELECT = {
  code: true,
  status: true,
  startDate: true,
  endDate: true,
  attachmentStorageKey: true,
  leaveType: { select: { key: true } },
} as const;

const CREATED: LeaveEventEntry = { event: 'created', after: 'draft' };
const SUBMITTED: LeaveEventEntry = { event: 'submitted', before: 'draft', after: 'pending' };

@Injectable()
export class LeaveSubmissionService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
    private readonly storage: AttachmentStorage,
    private readonly mails: MailQueue,
  ) {}

  /** Returns the new request's id. The file is stored first and removed again if the request is refused. */
  async create(
    actor: AuthenticatedUser,
    input: LeaveRequestInput,
    file: UploadedAttachment | undefined,
  ): Promise<string> {
    const attachment = file ? await this.store(file) : undefined;
    try {
      const { id, mails } = await this.tenant.db.$transaction((tx) =>
        this.insert(tx, actor, input, attachment),
      );
      await this.mails.addQuietly(mails);
      return id;
    } catch (error) {
      if (attachment) await this.storage.remove(attachment.attachmentStorageKey);
      throw error;
    }
  }

  /** Sends a saved draft. Its dates and balance are checked again: both may have changed since it was saved. */
  async submitDraft(actor: AuthenticatedUser, id: string): Promise<void> {
    const now = this.clock.now();
    const mails = await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      await lockPerson(tx, actor.id);
      const draft = await tx.leaveRequest.findFirst({
        where: { id, userId: actor.id },
        select: DRAFT_SELECT,
      });
      if (!draft) throw new ApiException('NOT_FOUND');
      if (draft.status !== 'draft') throw new ApiException('REQUEST_STATE_CHANGED');
      const type = leaveTypeKeySchema.parse(draft.leaveType.key);
      const period = { from: toIsoDate(draft.startDate), to: toIsoDate(draft.endDate) };
      const workingDays = await checkRequest(tx, actor.id, type, period, now);
      await checkOverlap(tx, actor.id, period);
      checkDocument(type, draft.attachmentStorageKey !== null);
      await tx.leaveRequest.updateMany({
        where: { id, status: 'draft' },
        data: { status: 'pending', submittedAt: now, workingDays },
      });
      await recordLeaveEvents(tx, actor.id, id, now, [SUBMITTED]);
      return this.route(tx, actor, id, draft.code, draft.leaveType.key, now);
    });
    await this.mails.addQuietly(mails);
  }

  private async insert(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    input: LeaveRequestInput,
    attachment: AttachmentColumns | undefined,
  ): Promise<{ id: string; mails: MailTask[] }> {
    const now = this.clock.now();
    await lockCompany(tx);
    await lockPerson(tx, actor.id);
    const leaveType = await tx.leaveType.findFirst({
      where: { key: input.type },
      select: { id: true },
    });
    if (!leaveType) throw new ApiException('NOT_FOUND');
    const workingDays = await checkRequest(tx, actor.id, input.type, input, now);
    const submit = input.intent === 'submit';
    if (submit) {
      await checkOverlap(tx, actor.id, input);
      checkDocument(input.type, attachment !== undefined);
    }
    const request = { input, leaveTypeId: leaveType.id, workingDays, attachment, now };
    const { id, code } = await this.createRow(tx, actor, request);
    await recordLeaveEvents(tx, actor.id, id, now, submit ? [CREATED, SUBMITTED] : [CREATED]);
    const mails = submit ? await this.route(tx, actor, id, code, input.type, now) : [];
    return { id, mails };
  }

  private async createRow(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    { input, leaveTypeId, workingDays, attachment, now }: NewRequest,
  ) {
    const submit = input.intent === 'submit';
    return tx.leaveRequest.create({
      data: {
        companyId: requireCompanyId(),
        code: await this.nextCode(tx, input.type, attachment !== undefined),
        userId: actor.id,
        leaveTypeId,
        startDate: asDbDate(input.from),
        endDate: asDbDate(input.to),
        workingDays,
        reason: input.reason,
        status: submit ? 'pending' : 'draft',
        submittedAt: submit ? now : null,
        createdAt: now,
        ...attachment,
      },
      select: { id: true, code: true },
    });
  }

  /** Takes the company's next number; the row lock keeps codes unique when requests arrive together. */
  private async nextCode(
    tx: TenantTransaction,
    type: LeaveTypeKey,
    withAttachment: boolean,
  ): Promise<string> {
    const company = await tx.company.update({
      where: { id: requireCompanyId() },
      data: { nextLeaveRequestNumber: { increment: 1 } },
      select: { nextLeaveRequestNumber: true, attachmentsAllowed: true },
    });
    if (withAttachment && !fileAllowed(type, company.attachmentsAllowed))
      throw new ApiException('ATTACHMENT_INVALID');
    return `R-${company.nextLeaveRequestNumber - 1}`;
  }

  private async store(file: UploadedAttachment): Promise<AttachmentColumns> {
    const { name, mimeType, content } = checkAttachment(file);
    return {
      attachmentStorageKey: await this.storage.save(requireCompanyId(), content),
      attachmentOriginalName: name,
      attachmentMimeType: mimeType,
      attachmentSizeBytes: content.length,
    };
  }

  /** Tells whoever decides it, or approves it here when nobody else can. */
  private async route(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    requestId: string,
    requestCode: string,
    leaveType: string,
    at: Date,
  ): Promise<MailTask[]> {
    const { ids } = await loadApproverRoute(tx, actor.id);
    if (ids.length === 0) {
      await approveAutomatically(tx, requestId, at);
      return [];
    }
    return notifyAboutLeave(tx, {
      recipientIds: ids,
      messageKey: 'leave.submitted',
      params: { actorId: actor.id, leaveType, requestCode },
      tone: 'warning',
      requestId,
      at,
    });
  }
}
