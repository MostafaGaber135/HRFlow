// Keeps every pending request with somebody who can decide it: approves one that nobody can, and moves requests to
// their new approvers when a line manager, a role or an account changes. Always inside the caller's transaction.
import type { MailTask } from '../mail/mail-task.js';
import { ApiException } from '../common/api-exception.js';
import { lockCompany } from '../tenancy/lock-company.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { chargeAnnual } from './leave-account.js';
import { loadApproverRoutes, type ApproverRoute } from './leave-approver.js';
import { lockPerson } from './leave-checks.js';
import { markNoticesRead, notifyAboutLeave, recordLeaveEvents } from './leave-events.js';
import { toIsoDate } from './leave-mapper.js';

const PENDING_SELECT = {
  id: true,
  code: true,
  userId: true,
  startDate: true,
  workingDays: true,
  leaveType: { select: { key: true } },
} as const;

interface PendingRequest {
  id: string;
  code: string;
  userId: string;
  startDate: Date;
  workingDays: number;
  leaveType: { key: string };
}

const TAKEN_FROM_ANNUAL = new Set(['annual', 'casual']);

/** Approves a pending request whose only possible approver is the person themselves. The actor is the system. */
export async function approveAutomatically(
  tx: TenantTransaction,
  requestId: string,
  now: Date,
): Promise<void> {
  const request = await tx.leaveRequest.findFirstOrThrow({
    where: { id: requestId },
    select: PENDING_SELECT,
  });
  await lockPerson(tx, request.userId);
  if (TAKEN_FROM_ANNUAL.has(request.leaveType.key))
    await chargeAnnual(tx, request.userId, toIsoDate(request.startDate), request.workingDays);
  await tx.leaveRequest.updateMany({
    where: { id: requestId, status: 'pending' },
    data: { status: 'approved', decidedAt: now },
  });
  await recordLeaveEvents(tx, null, requestId, now, [
    { event: 'auto_approved', before: 'pending', after: 'approved' },
  ]);
}

/** Approves what has no approver left. One whose balance no longer covers it stays, for its owner to withdraw. */
async function approveStuck(
  tx: TenantTransaction,
  request: PendingRequest,
  now: Date,
): Promise<MailTask[]> {
  try {
    await approveAutomatically(tx, request.id, now);
  } catch (error) {
    if (error instanceof ApiException) return [];
    throw error;
  }
  return notifyAboutLeave(tx, {
    recipientIds: [request.userId],
    messageKey: 'leave.approved',
    params: { leaveType: request.leaveType.key, requestCode: request.code },
    tone: 'success',
    requestId: request.id,
    at: now,
  });
}

async function moveRequest(
  tx: TenantTransaction,
  request: PendingRequest,
  before: ApproverRoute | undefined,
  after: ApproverRoute | undefined,
  now: Date,
): Promise<MailTask[]> {
  const was = new Set(before?.ids);
  const is = new Set(after?.ids);
  const messageKeys = ['leave.submitted'] as const;
  for (const recipientId of [...was].filter((id) => !is.has(id)))
    await markNoticesRead(tx, { requestId: request.id, at: now, recipientId, messageKeys });
  if (is.size === 0) return approveStuck(tx, request, now);
  return notifyAboutLeave(tx, {
    recipientIds: [...is].filter((id) => !was.has(id)),
    messageKey: 'leave.submitted',
    params: {
      actorId: request.userId,
      leaveType: request.leaveType.key,
      requestCode: request.code,
    },
    tone: 'warning',
    requestId: request.id,
    at: now,
  });
}

/**
 * Runs `change` and moves the pending requests it affects. Returns the e-mails to queue once the transaction has
 * committed. The company lock keeps a request from being sent to somebody who is just losing the right to decide.
 */
export async function withLeaveRouting<Result>(
  tx: TenantTransaction,
  now: Date,
  change: () => Promise<Result>,
): Promise<{ result: Result; mails: MailTask[] }> {
  await lockCompany(tx);
  const pending = await tx.leaveRequest.findMany({
    where: { status: 'pending' },
    select: PENDING_SELECT,
  });
  const owners = [...new Set(pending.map((request) => request.userId))];
  const before = await loadApproverRoutes(tx, owners);
  const result = await change();
  const after = await loadApproverRoutes(tx, owners);
  const mails: MailTask[] = [];
  for (const request of pending)
    mails.push(
      ...(await moveRequest(
        tx,
        request,
        before.get(request.userId),
        after.get(request.userId),
        now,
      )),
    );
  return { result, mails };
}
