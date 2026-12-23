// Counts stored requests again after the company's calendar changed, so a balance never keeps days that are now a
// holiday (or misses days that no longer are one). Drafts, pending and approved requests are counted with the same
// function as new ones; approved annual and casual leave moves the balance by the difference, even below zero:
// approved leave stays approved. Every change is audited with the days before and after.
import {
  addDays,
  leaveTypeKeySchema,
  totalDays,
  usesAnnualBalance,
  type IsoDate,
  type LeaveYearDays,
} from '@hrflow/shared';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { addUsedDays } from './leave-account.js';
import { lockPerson } from './leave-checks.js';
import { loadDayCounter, saveLeaveDays } from './leave-days.js';
import { LEAVE_ACTION_PREFIX, LEAVE_ENTITY } from './leave-events.js';

const COUNTED = ['draft', 'pending', 'approved'] as const;

const STORED_SELECT = {
  id: true,
  userId: true,
  status: true,
  startDate: true,
  endDate: true,
  leaveType: { select: { key: true } },
  years: { select: { year: true, days: true }, orderBy: { year: 'asc' } },
} as const satisfies Prisma.LeaveRequestSelect;
type StoredRequest = Prisma.LeaveRequestGetPayload<{ select: typeof STORED_SELECT }>;

/** What changed in the calendar, as the audit entry names it. */
export type CalendarChange = 'holiday' | 'working_days';

interface Recalculation {
  actorId: string;
  at: Date;
  cause: CalendarChange;
}

/** Days to add to each leave year to get from `before` to `after`; years that stay the same are left out. */
export function daysDifference(
  before: readonly LeaveYearDays[],
  after: readonly LeaveYearDays[],
): LeaveYearDays[] {
  const change = new Map<number, number>();
  for (const { year, days } of after) change.set(year, (change.get(year) ?? 0) + days);
  for (const { year, days } of before) change.set(year, (change.get(year) ?? 0) - days);
  return [...change].filter(([, days]) => days !== 0).map(([year, days]) => ({ year, days }));
}

async function saveChange(
  tx: TenantTransaction,
  request: StoredRequest,
  after: readonly LeaveYearDays[],
  { actorId, at, cause }: Recalculation,
): Promise<void> {
  const { id, userId, status, years } = request;
  await saveLeaveDays(tx, id, after);
  const type = leaveTypeKeySchema.parse(request.leaveType.key);
  if (status === 'approved' && usesAnnualBalance(type)) {
    await lockPerson(tx, userId);
    await addUsedDays(tx, userId, daysDifference(years, after));
  }
  const side = (parts: readonly LeaveYearDays[]) => ({
    status,
    days: totalDays(parts),
    years: parts.map(({ year, days }) => ({ year, days })),
  });
  await tx.auditLog.create({
    data: {
      companyId: requireCompanyId(),
      actorId,
      action: `${LEAVE_ACTION_PREFIX}recalculated`,
      entityType: LEAVE_ENTITY,
      entityId: id,
      before: side(years),
      after: { ...side(after), cause },
      createdAt: at,
    },
  });
}

/** Returns how many people had approved leave changed. The caller holds the company's lock. */
async function recalculate(
  tx: TenantTransaction,
  where: Prisma.LeaveRequestWhereInput,
  recalculation: Recalculation,
): Promise<number> {
  const requests = await tx.leaveRequest.findMany({
    where: { AND: [where, { status: { in: [...COUNTED] } }] },
    // A fixed order, so two changes never wait for each other's people.
    orderBy: [{ userId: 'asc' }, { id: 'asc' }],
    select: STORED_SELECT,
  });
  if (requests.length === 0) return 0;
  const count = await loadDayCounter(tx);
  const people = new Set<string>();
  for (const request of requests) {
    const after = count(leaveTypeKeySchema.parse(request.leaveType.key), {
      from: toIsoDate(request.startDate),
      to: toIsoDate(request.endDate),
    });
    if (daysDifference(request.years, after).length === 0) continue;
    await saveChange(tx, request, after, recalculation);
    if (request.status === 'approved') people.add(request.userId);
  }
  return people.size;
}

/** After holidays were added, moved or deleted: every request over one of these dates, past ones too. */
export function recalculateForDates(
  tx: TenantTransaction,
  dates: readonly IsoDate[],
  recalculation: Omit<Recalculation, 'cause'>,
): Promise<number> {
  if (dates.length === 0) return Promise.resolve(0);
  const covers = dates.map((date) => ({
    startDate: { lte: asDbDate(date) },
    endDate: { gte: asDbDate(date) },
  }));
  return recalculate(tx, { OR: covers }, { ...recalculation, cause: 'holiday' });
}

/** After the weekly working days changed: only leave that has not started, since the old week applied until today. */
export function recalculateFutureLeave(
  tx: TenantTransaction,
  today: IsoDate,
  recalculation: Omit<Recalculation, 'cause'>,
): Promise<number> {
  const tomorrow = asDbDate(addDays(today, 1));
  return recalculate(
    tx,
    { startDate: { gte: tomorrow } },
    { ...recalculation, cause: 'working_days' },
  );
}
