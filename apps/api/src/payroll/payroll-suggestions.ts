// Leave decided after a month was approved: what the change is worth, as a suggestion for the month that is still open.
// Compares the days stored in the approved payslip with what the same rules say now, for the days of that request only.
import {
  divideRounded,
  type IsoDate,
  type PayrollDay,
  type PayrollMonth,
  type PayrollSuggestion,
  type PayslipSnapshot,
  payslipSnapshotSchema,
  addMonthsTo,
} from '@hrflow/shared';
import { toIsoDate } from '../attendance/day-status.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { dailyDivisor, salaryOn } from './payroll-calculation.js';
import { bilingual, loadMonthSetup, loadPeopleMonth, loadSalaries } from './payroll-facts.js';

/** How many earlier months are looked at. */
const MONTHS_BACK = 12;
const HUNDRED = 100;

const REQUEST_SELECT = {
  id: true,
  code: true,
  status: true,
  userId: true,
  startDate: true,
  endDate: true,
  decidedAt: true,
} as const;

const cutOn = (days: readonly PayrollDay[], date: IsoDate) =>
  days.find((day) => day.date === date && day.reason !== 'late' && day.outcome === 'deducted')
    ?.percent ?? 0;

interface PaidMonth {
  runId: string;
  month: PayrollMonth;
  approvedAt: Date;
  userId: string;
  snapshot: PayslipSnapshot;
}

async function paidMonths(db: TenantTransaction, before: PayrollMonth): Promise<PaidMonth[]> {
  const runs = await db.payrollRun.findMany({
    where: { status: 'approved', month: { lt: before, gte: addMonthsTo(before, -MONTHS_BACK) } },
    select: {
      id: true,
      month: true,
      approvedAt: true,
      payslips: { select: { userId: true, snapshot: true } },
    },
    orderBy: { month: 'asc' },
  });
  return runs.flatMap(({ id, month, approvedAt, payslips }) =>
    approvedAt
      ? payslips.map(({ userId, snapshot }) => ({
          ...{ runId: id, month, approvedAt, userId },
          snapshot: payslipSnapshotSchema.parse(snapshot),
        }))
      : [],
  );
}

/** Decided since: after the approval, or withdrawn while the payslip still knew it as waiting. */
async function decidedSince(db: TenantTransaction, paid: readonly PaidMonth[]) {
  const waiting = paid.flatMap(({ snapshot }) =>
    snapshot.days.flatMap(({ request }) => (request?.status === 'pending' ? request.id : [])),
  );
  const first = paid.reduce(
    (min, { approvedAt }) => (approvedAt < min ? approvedAt : min),
    new Date(),
  );
  return db.leaveRequest.findMany({
    where: {
      userId: { in: [...new Set(paid.map(({ userId }) => userId))] },
      status: { in: ['approved', 'rejected', 'cancelled'] },
      OR: [{ id: { in: waiting } }, { decidedAt: { gt: first } }],
    },
    select: REQUEST_SELECT,
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });
}

type Decided = Awaited<ReturnType<typeof decidedSince>>[number];

const touches = ({ snapshot, approvedAt, userId }: PaidMonth, request: Decided) =>
  request.userId === userId &&
  toIsoDate(request.startDate) <= snapshot.to &&
  toIsoDate(request.endDate) >= snapshot.from &&
  ((request.decidedAt !== null && request.decidedAt > approvedAt) ||
    snapshot.days.some(
      (day) => day.request?.id === request.id && day.request.status === 'pending',
    ));

async function suggestionFor(
  db: TenantTransaction,
  paid: PaidMonth,
  request: Decided,
  now: Date,
): Promise<PayrollSuggestion | null> {
  const loaded = await loadMonthSetup(db, paid.month, now);
  // The month keeps the settings it was paid with.
  const setup = { ...loaded, settings: paid.snapshot.settings };
  const [current] = await loadPeopleMonth(db, setup, { userIds: [paid.userId] });
  if (!current) return null;
  const salaries = (await loadSalaries(db, [paid.userId])).get(paid.userId) ?? [];
  const divisor = dailyDivisor(setup.settings.dailyRate, setup.span, setup.policy.calendar);
  const [from, to] = [toIsoDate(request.startDate), toIsoDate(request.endDate)];
  const dates = [...new Set([...paid.snapshot.days, ...current.month.days].map(({ date }) => date))]
    .filter((date) => date >= from && date <= to)
    .sort();
  const changed: IsoDate[] = [];
  let weighted = 0n;
  for (const date of dates) {
    const difference = cutOn(paid.snapshot.days, date) - cutOn(current.month.days, date);
    if (difference === 0) continue;
    changed.push(date);
    weighted += BigInt(difference) * BigInt(salaryOn(salaries, date) ?? 0);
  }
  const amountPiasters = divideRounded(weighted, divisor * HUNDRED);
  if (amountPiasters === 0) return null;
  const { person } = current;
  return {
    runId: paid.runId,
    requestId: request.id,
    requestCode: request.code,
    requestStatus: request.status,
    month: paid.month,
    person: {
      id: person.id,
      name: bilingual(person),
      department: person.department ? bilingual(person.department) : null,
    },
    dates: changed,
    amountPiasters,
  };
}

/** Without those the owner already added or ignored. */
export async function findSuggestions(
  db: TenantTransaction,
  month: PayrollMonth,
  now: Date,
): Promise<PayrollSuggestion[]> {
  const paid = await paidMonths(db, month);
  if (paid.length === 0) return [];
  const [requests, answered] = await Promise.all([
    decidedSince(db, paid),
    db.payrollAdjustment.findMany({
      where: { sourceRequestId: { not: null } },
      select: { sourceRunId: true, sourceRequestId: true },
    }),
  ]);
  const done = new Set(
    answered.map((row) => `${row.sourceRunId ?? ''}:${row.sourceRequestId ?? ''}`),
  );
  const found: PayrollSuggestion[] = [];
  for (const request of requests)
    for (const entry of paid.filter((candidate) => touches(candidate, request))) {
      if (done.has(`${entry.runId}:${request.id}`)) continue;
      const suggestion = await suggestionFor(db, entry, request, now);
      if (suggestion) found.push(suggestion);
    }
  return found;
}
