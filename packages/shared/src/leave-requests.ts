// Contracts for leave requests: the new-request form, My requests, the approvals queue and the request detail
// with its comments and history. `viewer` says what the server will let the reader do; it is not a grant.
import { z } from 'zod';
import { bilingualSchema, optionalFilter } from './common-schemas.js';
import { genderSchema, leaveTypeKeySchema, requestStatusSchema } from './domain.js';
import { leaveBalanceSchema, leaveWarningSchema } from './leave-overview.js';
import { leavePolicySchema } from './leave-policy.js';
import {
  isValidLeaveRange,
  MAX_COMMENT_LENGTH,
  MAX_LEAVE_REASON_LENGTH,
  MIN_LEAVE_REASON_LENGTH,
} from './leave-rules.js';
import { isoDateSchema } from './working-days.js';

export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const ATTACHMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const attachmentMimeTypeSchema = z.enum(ATTACHMENT_MIME_TYPES);
export type AttachmentMimeType = z.infer<typeof attachmentMimeTypeSchema>;
export const MAX_ATTACHMENT_NAME_LENGTH = 120;
/** Name of the file part in the multipart form. */
export const ATTACHMENT_FIELD = 'attachment';
export const LEAVE_LIST_LIMIT = 100;

/** "draft" keeps the request private to its owner; "submit" sends it. Both pass the same rules, except that a draft
 *  may still miss the document its type needs. */
export const leaveIntentSchema = z.enum(['draft', 'submit']);
export type LeaveIntent = z.infer<typeof leaveIntentSchema>;

const reasonAndIntentSchema = z.object({
  reason: z.string().trim().max(MAX_LEAVE_REASON_LENGTH),
  intent: leaveIntentSchema,
});

export const leaveRequestInputSchema = reasonAndIntentSchema
  .extend({ type: leaveTypeKeySchema, from: isoDateSchema, to: isoDateSchema })
  .refine(isValidLeaveRange, { path: ['to'] })
  .refine(({ reason }) => reason.length >= MIN_LEAVE_REASON_LENGTH, {
    path: ['reason'],
    // Checked even when the dates are missing, so the form can show both messages together.
    when: ({ value }) => reasonAndIntentSchema.safeParse(value).success,
  });
export type LeaveRequestInput = z.infer<typeof leaveRequestInputSchema>;

/** Editing a draft: the same form, and what happens to the file it already has when no new one is sent. */
export const leaveDraftInputSchema = leaveRequestInputSchema.safeExtend({
  savedFile: z.enum(['keep', 'remove']),
});
export type LeaveDraftInput = z.infer<typeof leaveDraftInputSchema>;

export const leavePersonSchema = z.object({ id: z.uuid(), name: bilingualSchema });
export type LeavePerson = z.infer<typeof leavePersonSchema>;

/**
 * Who decides a request, worked out by the server when it is asked (apps/api/src/leave/leave-approver.ts): the line
 * manager; else the Company Admins, with `person` when there is only one; else nobody, and it is approved by itself.
 */
export const leaveApproverSchema = z.object({
  kind: z.enum(['manager', 'admins', 'automatic']),
  person: leavePersonSchema.nullable(),
});
export type LeaveApprover = z.infer<typeof leaveApproverSchema>;

const leaveYearDaysSchema = z.object({ year: z.number().int(), days: z.number().int().min(0) });

/** Everything the new-request form needs to preview the same rules the server applies (leave-rules.ts). */
export const leaveFormOptionsSchema = z.object({
  today: isoDateSchema,
  calendar: z.object({
    workingWeekdays: z.array(z.number().int().min(0).max(6)),
    holidays: z.array(isoDateSchema),
  }),
  /** The company policy the rules read their numbers from. */
  policy: leavePolicySchema,
  /** The person's own hire date (Hajj leave needs five years of service) and gender (maternity leave). */
  joinedOn: isoDateSchema,
  gender: genderSchema.nullable(),
  /** The annual account up to the next leave year, for a period that touches both. */
  annual: z.object({
    years: z.array(
      z.object({ year: z.number().int(), credit: z.number().int(), used: z.number().int() }),
    ),
    firstYear: z.number().int(),
    settleWithinYears: z.number().int(),
  }),
  /** Each type in this leave year and the next, so a period in the next one previews against its own year. */
  balances: z.array(leaveBalanceSchema.extend({ year: z.number().int() })),
  /** Casual days by leave year (pending and approved), and requests during the whole service for the
   *  "at most N times" rules. */
  usage: z.object({
    casualDays: z.array(leaveYearDaysSchema),
    childbirthTimes: z.number().int().min(0),
    hajjTimes: z.number().int().min(0),
    maternityTimes: z.number().int().min(0),
  }),
  warnings: z.array(leaveWarningSchema),
  toSettle: z.number().int().min(0),
  /** Where a request sent now would go. */
  approver: leaveApproverSchema,
  /** Files on other types; types that need a document always take one (leave-catalogue.ts). */
  attachmentsAllowed: z.boolean(),
});
export type LeaveFormOptions = z.infer<typeof leaveFormOptionsSchema>;
export type LeaveYearBalance = LeaveFormOptions['balances'][number];

/** A request's file: its name, and whether there is a stored file to open (older sample data has names only). */
export const requestAttachmentSchema = z.object({ name: z.string(), downloadable: z.boolean() });
export type RequestAttachment = z.infer<typeof requestAttachmentSchema>;

const requestSummarySchema = z.object({
  id: z.uuid(),
  code: z.string(),
  type: leaveTypeKeySchema,
  from: isoDateSchema,
  to: isoDateSchema,
  days: z.number().int().min(0),
  status: requestStatusSchema,
  createdAt: z.iso.datetime(),
  /** Null while it is a draft. */
  submittedAt: z.iso.datetime().nullable(),
  attachment: requestAttachmentSchema.nullable(),
  /** Sent after the company's notice period for its type. */
  lateNotice: z.boolean(),
});

export const leaveListQuerySchema = z.object({ status: optionalFilter(requestStatusSchema) });
export type LeaveListQuery = z.infer<typeof leaveListQuerySchema>;

export const leaveRequestListSchema = z.object({
  items: z.array(requestSummarySchema),
  total: z.number().int().min(0),
});
export type LeaveRequestList = z.infer<typeof leaveRequestListSchema>;
export type LeaveRequestSummary = LeaveRequestList['items'][number];

const leaveEmployeeSchema = leavePersonSchema.extend({ department: bilingualSchema.nullable() });

/**
 * What deciding a request does to the annual balance it is taken from in one leave year (annual and casual leave,
 * while it is a draft or pending): `before` leaves its days in this year out, `after` takes them. Casual leave also
 * shows the yearly cap it uses.
 */
export const balanceImpactSchema = z.object({
  year: z.number().int(),
  before: z.number().int(),
  after: z.number().int(),
  casual: z
    .object({
      usedBefore: z.number().int().min(0),
      usedAfter: z.number().int().min(0),
      maxDaysPerYear: z.number().int().min(0),
    })
    .nullable(),
});
export type BalanceImpact = z.infer<typeof balanceImpactSchema>;

export const pendingApprovalsSchema = z.object({
  items: z.array(
    requestSummarySchema.extend({
      employee: leaveEmployeeSchema,
      reason: z.string(),
      approver: leaveApproverSchema,
      /** False when it waits for somebody else and the reader may only step in (lv.all). */
      awaitsYou: z.boolean(),
      balanceImpact: z.array(balanceImpactSchema),
    }),
  ),
  total: z.number().int().min(0),
});
export type PendingApprovals = z.infer<typeof pendingApprovalsSchema>;
export type PendingApproval = PendingApprovals['items'][number];

export const pendingCountSchema = z.object({ pending: z.number().int().min(0) });
export type PendingCount = z.infer<typeof pendingCountSchema>;

export const LEAVE_EVENTS = [
  'created',
  'submitted',
  'approved',
  'auto_approved',
  'rejected',
  'commented',
  'comment_deleted',
  'edited',
  'withdrawn',
  // Its days were counted again after the company's calendar changed.
  'recalculated',
] as const;
export const leaveEventSchema = z.enum(LEAVE_EVENTS);
export type LeaveEvent = z.infer<typeof leaveEventSchema>;

export const leaveRequestDetailSchema = requestSummarySchema.extend({
  employee: leaveEmployeeSchema,
  lineManager: leavePersonSchema.nullable(),
  /** Who has to decide it now, or would once sent; null after the decision. */
  approver: leaveApproverSchema.nullable(),
  reason: z.string(),
  decision: z
    .object({
      by: leavePersonSchema.nullable(),
      at: z.iso.datetime(),
      /** Approved by itself: there was no other approver. */
      automatic: z.boolean(),
    })
    .nullable(),
  comments: z.array(
    z.object({
      id: z.uuid(),
      author: leavePersonSchema,
      body: z.string(),
      at: z.iso.datetime(),
      /** The author and the admins may; the reason of a rejection stays. */
      canDelete: z.boolean(),
    }),
  ),
  /** Newest first. */
  history: z.array(
    z.object({
      id: z.uuid(),
      event: leaveEventSchema,
      actor: leavePersonSchema.nullable(),
      at: z.iso.datetime(),
    }),
  ),
  viewer: z.object({
    canDecide: z.boolean(),
    /** Your own draft: send, edit or discard it. */
    canSubmit: z.boolean(),
    /** Your own request while nobody has decided it. */
    canWithdraw: z.boolean(),
  }),
  /** The days in each leave year the period touches. */
  years: z.array(leaveYearDaysSchema),
  /** Annual and casual requests while a draft or pending, one entry per leave year; empty otherwise. */
  balanceImpact: z.array(balanceImpactSchema),
});
export type LeaveRequestDetail = z.infer<typeof leaveRequestDetailSchema>;

export const leaveRequestIdSchema = z.uuid();

const commentText = z.string().trim().max(MAX_COMMENT_LENGTH);
export const leaveCommentSchema = z.object({ body: commentText.min(1) });
export type LeaveCommentInput = z.infer<typeof leaveCommentSchema>;
export const approveLeaveSchema = z.object({ comment: commentText.default('') });
/** Rejecting always explains why. */
export const rejectLeaveSchema = z.object({ comment: commentText.min(1) });
export type LeaveDecisionInput = z.infer<typeof approveLeaveSchema>;
