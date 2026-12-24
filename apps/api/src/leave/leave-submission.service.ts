// Creating, editing and submitting leave requests. Every rule is checked inside one transaction that first locks the
// person's row; days and balances are worked out here and never taken from the browser.
import { Injectable } from '@nestjs/common';
import {
  isLateNotice,
  isoDateInTimeZone,
  leaveTypeKeySchema,
  MIN_LEAVE_REASON_LENGTH,
  totalDays,
  type IsoDate,
  type LeaveDraftInput,
  type LeaveRequestInput,
  type LeaveTypeKey,
  type LeaveYearDays,
} from '@hrflow/shared';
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
import { loadLeaveSetup } from './leave-account.js';
import { loadApproverRoute } from './leave-approver.js';
import { saveLeaveDays } from './leave-days.js';
import { findOwnDraft } from './leave-drafts.js';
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

/** What the form says, checked and counted. */
interface CheckedInput {
  input: LeaveRequestInput;
  leaveTypeId: string;
  parts: LeaveYearDays[];
}

const NO_ATTACHMENT = {
  attachmentStorageKey: null,
  attachmentOriginalName: null,
  attachmentMimeType: null,
  attachmentSizeBytes: null,
};

const formColumns = ({ input, leaveTypeId }: CheckedInput) => ({
  leaveTypeId,
  startDate: asDbDate(input.from),
  endDate: asDbDate(input.to),
  reason: input.reason,
});

const CREATED: LeaveEventEntry = { event: 'created', after: 'draft' };
const EDITED: LeaveEventEntry = { event: 'edited', before: 'draft', after: 'draft' };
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

  /** Saves a draft's form again, and sends it when asked to. A replaced or removed file leaves the disk last. */
  async updateDraft(
    actor: AuthenticatedUser,
    id: string,
    input: LeaveDraftInput,
    file: UploadedAttachment | undefined,
  ): Promise<void> {
    const attachment = file ? await this.store(file) : undefined;
    try {
      const { mails, unused } = await this.tenant.db.$transaction((tx) =>
        this.edit(tx, actor, id, input, attachment),
      );
      if (unused) await this.storage.remove(unused);
      await this.mails.addQuietly(mails);
    } catch (error) {
      if (attachment) await this.storage.remove(attachment.attachmentStorageKey);
      throw error;
    }
  }

  /** Sends a saved draft. Everything is checked again: dates, balance and calendar may have changed since. */
  async submitDraft(actor: AuthenticatedUser, id: string): Promise<void> {
    const now = this.clock.now();
    const mails = await this.tenant.db.$transaction(async (tx) => {
      const draft = await this.lockDraft(tx, actor.id, id);
      const type = leaveTypeKeySchema.parse(draft.leaveType.key);
      const period = { from: toIsoDate(draft.startDate), to: toIsoDate(draft.endDate) };
      if (draft.reason.length < MIN_LEAVE_REASON_LENGTH)
        throw new ApiException('VALIDATION_FAILED', { reason: 'too_small' });
      const parts = await checkRequest(tx, actor.id, type, period, now);
      await checkOverlap(tx, actor.id, period);
      checkDocument(type, draft.attachmentStorageKey !== null);
      await saveLeaveDays(tx, id, parts);
      return this.send(tx, actor, { id, code: draft.code, type, from: period.from }, now);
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
    const checked = await this.check(tx, actor.id, input, attachment !== undefined, now);
    const { id, code } = await tx.leaveRequest.create({
      data: {
        companyId: requireCompanyId(),
        code: await this.nextCode(tx, input.type, attachment !== undefined),
        userId: actor.id,
        ...formColumns(checked),
        workingDays: totalDays(checked.parts),
        status: 'draft',
        createdAt: now,
        ...attachment,
      },
      select: { id: true, code: true },
    });
    await saveLeaveDays(tx, id, checked.parts);
    await recordLeaveEvents(tx, actor.id, id, now, [CREATED]);
    const request = { id, code, type: input.type, from: input.from };
    return { id, mails: input.intent === 'submit' ? await this.send(tx, actor, request, now) : [] };
  }

  private async edit(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    id: string,
    input: LeaveDraftInput,
    attachment: AttachmentColumns | undefined,
  ): Promise<{ mails: MailTask[]; unused: string | null }> {
    const now = this.clock.now();
    const draft = await this.lockDraft(tx, actor.id, id);
    const { attachmentsAllowed } = await tx.company.findFirstOrThrow({
      select: { attachmentsAllowed: true },
    });
    const allowed = fileAllowed(input.type, attachmentsAllowed);
    if (attachment && !allowed) throw new ApiException('ATTACHMENT_INVALID');
    // The saved file goes when it is replaced or removed, or when the new type takes none.
    const keeps = !attachment && allowed && input.savedFile === 'keep';
    const hasFile = attachment !== undefined || (keeps && draft.attachmentStorageKey !== null);
    const checked = await this.check(tx, actor.id, input, hasFile, now);
    await tx.leaveRequest.updateMany({
      where: { id, status: 'draft' },
      data: { ...formColumns(checked), ...(keeps ? {} : (attachment ?? NO_ATTACHMENT)) },
    });
    await saveLeaveDays(tx, id, checked.parts);
    await recordLeaveEvents(tx, actor.id, id, now, [EDITED]);
    const request = { id, code: draft.code, type: input.type, from: input.from };
    return {
      mails: input.intent === 'submit' ? await this.send(tx, actor, request, now) : [],
      unused: keeps ? null : draft.attachmentStorageKey,
    };
  }

  /**
   * The same rules for a draft and a sent request. Only a draft may still miss its document, unless it starts in the
   * past: the document is what allows that.
   */
  private async check(
    tx: TenantTransaction,
    userId: string,
    input: LeaveRequestInput,
    hasFile: boolean,
    now: Date,
  ): Promise<CheckedInput> {
    const leaveType = await tx.leaveType.findFirst({
      where: { key: input.type },
      select: { id: true },
    });
    if (!leaveType) throw new ApiException('NOT_FOUND');
    const parts = await checkRequest(tx, userId, input.type, input, now);
    await checkOverlap(tx, userId, input);
    const { timeZone } = await loadLeaveSetup(tx);
    const begun = input.from < isoDateInTimeZone(now, timeZone);
    if (input.intent === 'submit' || begun) checkDocument(input.type, hasFile);
    return { input, leaveTypeId: leaveType.id, parts };
  }

  private async lockDraft(tx: TenantTransaction, userId: string, id: string) {
    await lockCompany(tx);
    await lockPerson(tx, userId);
    return findOwnDraft(tx, userId, id);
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

  /** Against the company's notice period today; a later change of the setting does not make it late. */
  private async isLate(tx: TenantTransaction, type: LeaveTypeKey, from: IsoDate, now: Date) {
    const { policy, timeZone } = await loadLeaveSetup(tx);
    return isLateNotice(type, from, isoDateInTimeZone(now, timeZone), policy);
  }

  /** Draft to pending: tells whoever decides it, or approves it here when nobody else can. */
  private async send(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    { id, code, type, from }: { id: string; code: string; type: LeaveTypeKey; from: IsoDate },
    /** The entries written before this one in the same action come first in the history. */
    now: Date,
  ): Promise<MailTask[]> {
    const at = new Date(now.getTime() + 1);
    await tx.leaveRequest.updateMany({
      where: { id, status: 'draft' },
      data: {
        status: 'pending',
        submittedAt: now,
        lateNotice: await this.isLate(tx, type, from, now),
      },
    });
    await recordLeaveEvents(tx, actor.id, id, at, [SUBMITTED]);
    const { ids } = await loadApproverRoute(tx, actor.id);
    if (ids.length === 0) {
      await approveAutomatically(tx, id, new Date(at.getTime() + 1));
      return [];
    }
    return notifyAboutLeave(tx, {
      recipientIds: ids,
      messageKey: 'leave.submitted',
      params: { actorId: actor.id, leaveType: type, requestCode: code },
      tone: 'warning',
      requestId: id,
      at: now,
    });
  }
}
