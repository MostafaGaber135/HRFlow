// The monthly run: draft, review, approved. Every edit of a draft works all payslips out again. Approval checks that
// nothing changed since, then the database refuses any further change (migrations/20261226100400_payroll_lock). Every
// write takes the company's lock first, so two people never work on two versions of one month.
import { Injectable } from '@nestjs/common';
import {
  addMonthsTo,
  isoDateInTimeZone,
  lastDayOf,
  monthOf,
  payslipLineSchema,
  payslipSnapshotSchema,
  type AdjustmentInput,
  type ApproveRun,
  type DayDecision,
  type ManualFields,
  type PayrollMonth,
  type PayrollRun,
  type PayrollRunList,
  type PayrollRunRow,
  type PayrollStatus,
  type SuggestionAnswer,
} from '@hrflow/shared';
import { asDbDate, toIsoDate } from '../attendance/day-status.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import { notify } from '../notifications/notify.js';
import { lockCompany } from '../tenancy/lock-company.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { auditPayroll, type PayrollAction } from './payroll-audit.js';
import { bilingual, draftMonth, type MonthDraft, type PayslipDraft } from './payroll-facts.js';
import { findSuggestions } from './payroll-suggestions.js';

type Actor = Pick<AuthenticatedUser, 'id'>;

/** A run can be started for the current month and this many before it. */
const MONTHS_BACK = 12;
/** A few hundred people are worked out inside one transaction. */
const TRANSACTION = { timeout: 60_000, maxWait: 15_000 };

export const PAYSLIP_SELECT = {
  id: true,
  userId: true,
  snapshot: true,
  grossPiasters: true,
  deductionsPiasters: true,
  netPiasters: true,
  shortfallPiasters: true,
  lines: {
    select: { kind: true, amountPiasters: true, details: true },
    orderBy: { position: 'asc' },
  },
} as const satisfies Prisma.PayslipSelect;
type PayslipRow = Prisma.PayslipGetPayload<{ select: typeof PAYSLIP_SELECT }>;

/** Same content, same text, whatever order the database returns the keys in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    typeof inner === 'object' && inner !== null && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  );
}

const contentOfDraft = ({ userId, snapshot, pay }: PayslipDraft) =>
  canonical({ userId, snapshot, pay });
const contentOfRow = ({ id: _id, userId, snapshot, ...pay }: PayslipRow) =>
  canonical({ userId, snapshot, pay });

function isOutdated(rows: readonly PayslipRow[], draft: MonthDraft): boolean {
  const stored = rows.map(contentOfRow).sort();
  const now = draft.payslips.map(contentOfDraft).sort();
  return stored.length !== now.length || stored.some((content, index) => content !== now[index]);
}

export function toPayslipParts(row: PayslipRow) {
  return {
    id: row.id,
    snapshot: payslipSnapshotSchema.parse(row.snapshot),
    lines: row.lines.map((line) => payslipLineSchema.parse(line)),
    grossPiasters: row.grossPiasters,
    deductionsPiasters: row.deductionsPiasters,
    netPiasters: row.netPiasters,
    shortfallPiasters: row.shortfallPiasters,
  };
}

@Injectable()
export class PayrollRunsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async list(): Promise<PayrollRunList> {
    const { db } = this.tenant;
    const [runs, totals, company] = await Promise.all([
      db.payrollRun.findMany({ orderBy: { month: 'desc' } }),
      db.payslip.groupBy({
        by: ['runId'],
        _count: { _all: true },
        _sum: { grossPiasters: true, deductionsPiasters: true, netPiasters: true },
      }),
      db.company.findFirstOrThrow({ select: { createdAt: true, timeZone: true } }),
    ]);
    const current = monthOf(isoDateInTimeZone(this.clock.now(), company.timeZone));
    const startedOn = isoDateInTimeZone(company.createdAt, company.timeZone);
    const first = monthOf(startedOn);
    const taken = new Set(runs.map((run) => run.month));
    const openMonths = Array.from({ length: MONTHS_BACK + 1 }, (_, back) =>
      addMonthsTo(current, -back),
    ).filter((month) => month >= first && !taken.has(month));
    return {
      openMonths,
      startedOn,
      runs: runs.map((run): PayrollRunRow => {
        const sum = totals.find((row) => row.runId === run.id);
        return {
          id: run.id,
          month: run.month,
          status: run.status,
          approvedAt: run.approvedAt?.toISOString() ?? null,
          totals: {
            people: sum?._count._all ?? 0,
            grossPiasters: sum?._sum.grossPiasters ?? 0,
            deductionsPiasters: sum?._sum.deductionsPiasters ?? 0,
            netPiasters: sum?._sum.netPiasters ?? 0,
          },
        };
      }),
    };
  }

  async read(id: string): Promise<PayrollRun> {
    const { db } = this.tenant;
    const now = this.clock.now();
    const run = await db.payrollRun.findFirst({
      where: { id },
      include: {
        payslips: { select: PAYSLIP_SELECT },
        manual: true,
        adjustments: { where: { ignored: false }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
        decisions: true,
      },
    });
    if (!run) throw new ApiException('NOT_FOUND');
    const open = run.status !== 'approved';
    const draft = open ? await draftMonth(db, run.month, now, id) : null;
    const sum = (key: 'grossPiasters' | 'deductionsPiasters' | 'netPiasters') =>
      run.payslips.reduce((total, row) => total + row[key], 0);
    const payslips = run.payslips.map((row) => {
      const manual = run.manual.find((entry) => entry.userId === row.userId);
      const own = run.decisions.filter((entry) => entry.userId === row.userId && entry.reason);
      return {
        ...toPayslipParts(row),
        userId: row.userId,
        taxPiasters: manual?.taxPiasters ?? null,
        insurancePiasters: manual?.insurancePiasters ?? null,
        adjustments: run.adjustments
          .filter((entry) => entry.userId === row.userId)
          .map(({ id: key, amountPiasters, reason }) => ({ id: key, amountPiasters, reason })),
        waiveReasons: Object.fromEntries(
          own.map((entry) => [toIsoDate(entry.date), entry.reason ?? '']),
        ),
      };
    });
    payslips.sort((a, b) => (a.snapshot.employeeNumber < b.snapshot.employeeNumber ? -1 : 1));
    return {
      id: run.id,
      month: run.month,
      status: run.status,
      approvedAt: run.approvedAt?.toISOString() ?? null,
      calculatedAt: run.calculatedAt.toISOString(),
      outdated: draft !== null && isOutdated(run.payslips, draft),
      monthEnded: draft === null || draft.setup.today > lastDayOf(run.month),
      totals: {
        people: payslips.length,
        grossPiasters: sum('grossPiasters'),
        deductionsPiasters: sum('deductionsPiasters'),
        netPiasters: sum('netPiasters'),
      },
      withoutSalary: (draft?.withoutSalary ?? []).map((person) => ({
        id: person.id,
        name: bilingual(person),
        department: person.department ? bilingual(person.department) : null,
      })),
      payslips,
      suggestions: run.status === 'draft' ? await findSuggestions(db, run.month, now) : [],
    };
  }

  /** The unique key on company and month is the final word when two people start the same month together. */
  async create(actor: Actor, month: PayrollMonth): Promise<string> {
    if (!(await this.list()).openMonths.includes(month)) {
      const existing = await this.tenant.db.payrollRun.count({ where: { month } });
      if (existing > 0) throw new ApiException('PAYROLL_RUN_EXISTS');
      throw new ApiException('VALIDATION_FAILED', { month: 'invalid' });
    }
    try {
      return await this.tenant.db.$transaction(async (tx) => {
        await lockCompany(tx);
        const { id } = await tx.payrollRun.create({
          data: { companyId: requireCompanyId(), month, calculatedAt: this.clock.now() },
          select: { id: true },
        });
        await this.calculate(tx, { id, month });
        await this.audit(tx, actor, 'payroll.run_created', month);
        return id;
      }, TRANSACTION);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ApiException('PAYROLL_RUN_EXISTS');
      throw error;
    }
  }

  async recalculate(actor: Actor, id: string): Promise<void> {
    await this.edit(id, (tx, { month }) =>
      this.audit(tx, actor, 'payroll.run_recalculated', month),
    );
  }

  async discard(actor: Actor, id: string): Promise<void> {
    await this.inState(id, ['draft'], async (tx, { month }) => {
      await tx.payrollRun.deleteMany({ where: { id } });
      await this.audit(tx, actor, 'payroll.run_deleted', month);
    });
  }

  async review(actor: Actor, id: string): Promise<void> {
    await this.inState(id, ['draft'], async (tx, run) => {
      await this.assertCurrent(tx, run);
      await tx.payrollRun.updateMany({ where: { id }, data: { status: 'review' } });
      await this.audit(tx, actor, 'payroll.run_reviewed', run.month);
    });
  }

  async reopen(actor: Actor, id: string): Promise<void> {
    await this.inState(id, ['review'], async (tx, { month }) => {
      await tx.payrollRun.updateMany({ where: { id }, data: { status: 'draft' } });
      await this.audit(tx, actor, 'payroll.run_reopened', month);
    });
  }

  async approve(actor: Actor, id: string, { confirm }: ApproveRun): Promise<void> {
    await this.inState(id, ['review'], async (tx, run) => {
      const { rows, draft } = await this.assertCurrent(tx, run);
      if (draft.setup.today <= lastDayOf(run.month)) throw new ApiException('PAYROLL_MONTH_OPEN');
      const warned =
        draft.withoutSalary.length > 0 ||
        draft.payslips.some(({ snapshot }) => snapshot.warnings.length > 0);
      if (warned && !confirm) throw new ApiException('PAYROLL_CONFIRMATION');
      const at = this.clock.now();
      await this.audit(tx, actor, 'payroll.run_approved', run.month);
      await notify(tx, {
        recipientIds: rows.map((row) => row.userId),
        messageKey: 'payroll.payslipReady',
        params: { month: run.month },
        tone: 'success',
        at,
      });
      // Last, because from here on the database refuses every change to this run.
      await tx.payrollRun.updateMany({
        where: { id },
        data: { status: 'approved', approvedAt: at, approvedById: actor.id },
      });
    });
  }

  async decideDay(actor: Actor, id: string, input: DayDecision): Promise<void> {
    await this.edit(id, async (tx, run) => {
      const { userId, choice } = input;
      const payslip = await this.payslipOf(tx, id, userId);
      const day = payslipSnapshotSchema
        .parse(payslip.snapshot)
        .days.find(({ date }) => date === input.date);
      // Leave asked for in time is never deducted, so there is nothing to choose.
      if (!day || day.outcome === 'kept') throw new ApiException('NOT_FOUND');
      const date = asDbDate(input.date);
      await tx.payrollDayDecision.deleteMany({ where: { runId: id, userId, date } });
      if (choice !== 'reset')
        await tx.payrollDayDecision.create({
          data: {
            ...{ companyId: requireCompanyId(), runId: id, userId, date, choice },
            reason: input.choice === 'waive' ? input.reason : null,
          },
        });
      await this.audit(tx, actor, 'payroll.day_decided', userId, run.month);
    });
  }

  async setManual(actor: Actor, id: string, input: ManualFields): Promise<void> {
    await this.edit(id, async (tx, run) => {
      const { userId, taxPiasters, insurancePiasters } = input;
      await this.payslipOf(tx, id, userId);
      await tx.payrollManualFields.deleteMany({ where: { runId: id, userId } });
      await tx.payrollManualFields.create({
        data: {
          companyId: requireCompanyId(),
          ...{ runId: id, userId, taxPiasters, insurancePiasters },
        },
      });
      await this.audit(tx, actor, 'payroll.manual_changed', userId, run.month);
    });
  }

  async addAdjustment(actor: Actor, id: string, input: AdjustmentInput): Promise<void> {
    await this.edit(id, async (tx, run) => {
      await this.payslipOf(tx, id, input.userId);
      await tx.payrollAdjustment.create({
        data: { companyId: requireCompanyId(), runId: id, ...input, createdAt: this.clock.now() },
      });
      await this.audit(tx, actor, 'payroll.adjustment_added', input.userId, run.month);
    });
  }

  async removeAdjustment(actor: Actor, id: string, adjustmentId: string): Promise<void> {
    await this.edit(id, async (tx, run) => {
      const row = await tx.payrollAdjustment.findFirst({
        where: { id: adjustmentId, runId: id },
        select: { userId: true },
      });
      if (!row) throw new ApiException('NOT_FOUND');
      await tx.payrollAdjustment.deleteMany({ where: { id: adjustmentId, runId: id } });
      await this.audit(tx, actor, 'payroll.adjustment_removed', row.userId, run.month);
    });
  }

  /** The amount is worked out here again, never taken from the browser. */
  async answerSuggestion(actor: Actor, id: string, answer: SuggestionAnswer): Promise<void> {
    await this.edit(id, async (tx, run) => {
      const suggestion = (await findSuggestions(tx, run.month, this.clock.now())).find(
        ({ runId, requestId }) => runId === answer.runId && requestId === answer.requestId,
      );
      if (!suggestion) throw new ApiException('NOT_FOUND');
      const userId = suggestion.person.id;
      const ignored = answer.action === 'ignore';
      if (!ignored) await this.payslipOf(tx, id, userId);
      await tx.payrollAdjustment.create({
        data: {
          ...{ companyId: requireCompanyId(), runId: id, userId, ignored },
          amountPiasters: suggestion.amountPiasters,
          reason: answer.reason,
          sourceRunId: answer.runId,
          sourceRequestId: answer.requestId,
          createdAt: this.clock.now(),
        },
      });
      await this.audit(tx, actor, 'payroll.adjustment_added', userId, run.month);
    });
  }

  private async payslipOf(tx: TenantTransaction, runId: string, userId: string) {
    const payslip = await tx.payslip.findFirst({
      where: { runId, userId },
      select: { snapshot: true },
    });
    if (!payslip) throw new ApiException('NOT_FOUND');
    return payslip;
  }

  /** Changes a draft and works it out again in the same transaction. */
  private async edit(
    id: string,
    change: (tx: TenantTransaction, run: { id: string; month: PayrollMonth }) => Promise<void>,
  ): Promise<void> {
    await this.inState(id, ['draft'], async (tx, run) => {
      await change(tx, run);
      await this.calculate(tx, run);
    });
  }

  private async inState(
    id: string,
    allowed: readonly PayrollStatus[],
    work: (tx: TenantTransaction, run: { id: string; month: PayrollMonth }) => Promise<void>,
  ): Promise<void> {
    await this.tenant.db.$transaction(async (tx) => {
      await lockCompany(tx);
      const run = await tx.payrollRun.findFirst({
        where: { id },
        select: { id: true, month: true, status: true },
      });
      if (!run) throw new ApiException('NOT_FOUND');
      if (run.status === 'approved') throw new ApiException('PAYROLL_LOCKED');
      if (!allowed.includes(run.status)) throw new ApiException('PAYROLL_STATE_CHANGED');
      await work(tx, run);
    }, TRANSACTION);
  }

  /** What is approved is what was looked at: same people, days and amounts, and no day left open. */
  private async assertCurrent(tx: TenantTransaction, run: { id: string; month: PayrollMonth }) {
    const rows = await tx.payslip.findMany({ where: { runId: run.id }, select: PAYSLIP_SELECT });
    const draft = await draftMonth(tx, run.month, this.clock.now(), run.id);
    if (isOutdated(rows, draft)) throw new ApiException('PAYROLL_OUTDATED');
    const undecided = draft.payslips.some(({ snapshot }) =>
      snapshot.days.some((day) => day.outcome === 'undecided'),
    );
    if (undecided) throw new ApiException('PAYROLL_UNDECIDED_DAYS');
    return { rows, draft };
  }

  private async calculate(
    tx: TenantTransaction,
    { id, month }: { id: string; month: PayrollMonth },
  ): Promise<void> {
    const now = this.clock.now();
    const { payslips } = await draftMonth(tx, month, now, id);
    const companyId = requireCompanyId();
    await tx.payslip.deleteMany({ where: { runId: id } });
    const rows = payslips.map((payslip) => ({ ...payslip, id: crypto.randomUUID() }));
    await tx.payslip.createMany({
      data: rows.map(({ id: payslipId, userId, snapshot, pay }) => {
        const { lines: _lines, ...amounts } = pay;
        return { id: payslipId, companyId, runId: id, userId, snapshot, ...amounts };
      }),
    });
    await tx.payslipLine.createMany({
      data: rows.flatMap(({ id: payslipId, pay }) =>
        pay.lines.map((line, position) => ({ companyId, payslipId, position, ...line })),
      ),
    });
    await tx.payrollRun.updateMany({ where: { id }, data: { calculatedAt: now } });
  }

  private audit(
    tx: TenantTransaction,
    actor: Actor,
    action: PayrollAction,
    about: string,
    month?: string,
  ): Promise<void> {
    return auditPayroll(tx, { actorId: actor.id, action, about, month, at: this.clock.now() });
  }
}
