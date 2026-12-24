// Prisma selections for leave requests and their mapping to the shared contracts: list rows, the approvals
// queue and the full detail. Only the fields selected here can ever reach the client.
import {
  leaveEventSchema,
  leaveTypeKeySchema,
  type BalanceImpact,
  type LeavePerson,
  type LeaveRequestDetail,
  type LeaveRequestSummary,
  type LeaveApprover,
  type PendingApproval,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import type { Prisma } from '../generated/prisma/client.js';
import { LEAVE_ACTION_PREFIX } from './leave-events.js';

export const PERSON_SELECT = { id: true, nameAr: true, nameEn: true } as const;
const DEPARTMENT_SELECT = { nameAr: true, nameEn: true } as const;

export const SUMMARY_SELECT = {
  id: true,
  code: true,
  startDate: true,
  endDate: true,
  workingDays: true,
  status: true,
  createdAt: true,
  submittedAt: true,
  attachmentOriginalName: true,
  attachmentStorageKey: true,
  lateNotice: true,
  leaveType: { select: { key: true } },
} as const;

export const APPROVAL_SELECT = {
  ...SUMMARY_SELECT,
  reason: true,
  years: { select: { year: true, days: true }, orderBy: { year: 'asc' } },
  user: { select: { ...PERSON_SELECT, department: { select: DEPARTMENT_SELECT } } },
} as const satisfies Prisma.LeaveRequestSelect;

export const DETAIL_SELECT = {
  ...APPROVAL_SELECT,
  userId: true,
  decidedAt: true,
  decidedBy: { select: PERSON_SELECT },
  user: {
    select: {
      ...PERSON_SELECT,
      department: { select: DEPARTMENT_SELECT },
      manager: { select: PERSON_SELECT },
    },
  },
  comments: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { id: true, body: true, createdAt: true, author: { select: PERSON_SELECT } },
  },
} as const satisfies Prisma.LeaveRequestSelect;

export const HISTORY_SELECT = {
  id: true,
  action: true,
  createdAt: true,
  actor: { select: PERSON_SELECT },
} as const;

type SummaryRow = Prisma.LeaveRequestGetPayload<{ select: typeof SUMMARY_SELECT }>;
export type ApprovalRow = Prisma.LeaveRequestGetPayload<{ select: typeof APPROVAL_SELECT }>;
type DetailRow = Prisma.LeaveRequestGetPayload<{ select: typeof DETAIL_SELECT }>;
type HistoryRow = Prisma.AuditLogGetPayload<{ select: typeof HISTORY_SELECT }>;

export const toIsoDate = (date: Date) => date.toISOString().slice(0, 10);

const toName = (row: { nameAr: string; nameEn: string }) => ({
  ar: row.nameAr,
  en: row.nameEn || row.nameAr,
});

export function toPerson(row: { id: string; nameAr: string; nameEn: string }): LeavePerson {
  return { id: row.id, name: toName(row) };
}

function toEmployee(user: ApprovalRow['user']) {
  return { ...toPerson(user), department: user.department ? toName(user.department) : null };
}

export function toSummary(row: SummaryRow): LeaveRequestSummary {
  return {
    id: row.id,
    code: row.code,
    type: leaveTypeKeySchema.parse(row.leaveType.key),
    from: toIsoDate(row.startDate),
    to: toIsoDate(row.endDate),
    days: row.workingDays,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    attachment: row.attachmentOriginalName
      ? { name: row.attachmentOriginalName, downloadable: row.attachmentStorageKey !== null }
      : null,
    lateNotice: row.lateNotice,
  };
}

export function toApproval(
  row: ApprovalRow,
  approver: LeaveApprover,
  awaitsYou: boolean,
  balanceImpact: BalanceImpact[],
): PendingApproval {
  return {
    ...toSummary(row),
    employee: toEmployee(row.user),
    reason: row.reason,
    approver,
    awaitsYou,
    balanceImpact,
  };
}

function toHistory(rows: readonly HistoryRow[]): LeaveRequestDetail['history'] {
  return rows.flatMap((row) => {
    const event = leaveEventSchema.safeParse(row.action.slice(LEAVE_ACTION_PREFIX.length));
    if (!event.success) return [];
    const actor = row.actor ? toPerson(row.actor) : null;
    return [{ id: row.id, event: event.data, actor, at: row.createdAt.toISOString() }];
  });
}

interface DecidedRow {
  status: string;
  decidedAt: Date | null;
  decidedBy: { id: string } | null;
}

/** The comment written together with a rejection: the reason the employee was given. */
export function isRejectionReason(
  { status, decidedAt, decidedBy }: DecidedRow,
  comment: { createdAt: Date; author: { id: string } },
): boolean {
  return (
    status === 'rejected' &&
    comment.author.id === decidedBy?.id &&
    comment.createdAt.getTime() === decidedAt?.getTime()
  );
}

/** Its author, and the admins (the owner is one). */
export function mayDeleteComment(
  actor: Pick<AuthenticatedUser, 'id' | 'roleKey'>,
  authorId: string,
): boolean {
  return actor.id === authorId || actor.roleKey === 'admin';
}

function toComments(row: DetailRow, actor: AuthenticatedUser): LeaveRequestDetail['comments'] {
  return row.comments.map((comment) => ({
    id: comment.id,
    author: toPerson(comment.author),
    body: comment.body,
    at: comment.createdAt.toISOString(),
    canDelete: mayDeleteComment(actor, comment.author.id) && !isRejectionReason(row, comment),
  }));
}

export function toDetail(
  row: DetailRow,
  history: readonly HistoryRow[],
  viewer: LeaveRequestDetail['viewer'],
  actor: AuthenticatedUser,
): Omit<LeaveRequestDetail, 'approver' | 'balanceImpact'> {
  const events = toHistory(history);
  return {
    ...toSummary(row),
    employee: toEmployee(row.user),
    lineManager: row.user.manager ? toPerson(row.user.manager) : null,
    reason: row.reason,
    years: row.years,
    decision: row.decidedAt
      ? {
          by: row.decidedBy ? toPerson(row.decidedBy) : null,
          at: row.decidedAt.toISOString(),
          automatic: events.some(({ event }) => event === 'auto_approved'),
        }
      : null,
    comments: toComments(row, actor),
    history: events,
    viewer,
  };
}
