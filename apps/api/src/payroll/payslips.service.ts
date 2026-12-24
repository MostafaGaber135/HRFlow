// Reading payslips. A person sees their own and only once the month is approved; everybody else needs payroll.view.
// Anything else is "not found", so nobody learns that a payslip exists.
import { Injectable } from '@nestjs/common';
import type { Locale, MyPayslips, Payslip } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import { RateLimiter, type RateRule } from '../security/rate-limiter.js';
import { inLanguage } from '../demo/demo-text.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { auditPayroll } from './payroll-audit.js';
import { writePayrollExcel } from './payroll-excel.js';
import { PAYSLIP_SELECT, PayrollRunsService, toPayslipParts } from './payroll-runs.service.js';
import { writePayslipPdf } from './payslip-pdf.js';

/** The same limit as the other files. */
const FILE_RULE: RateRule = { limit: 20, windowSeconds: 60 };

export interface PayrollFile {
  name: string;
  content: NodeJS.ReadableStream;
}

@Injectable()
export class PayslipsService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly runs: PayrollRunsService,
    private readonly clock: Clock,
    private readonly limiter: RateLimiter,
  ) {}

  async mine(actor: AuthenticatedUser): Promise<MyPayslips> {
    const rows = await this.tenant.db.payslip.findMany({
      where: { userId: actor.id, run: { status: 'approved' } },
      select: { id: true, netPiasters: true, run: { select: { month: true } } },
      orderBy: { run: { month: 'desc' } },
    });
    return rows.map(({ id, netPiasters, run }) => ({ id, netPiasters, month: run.month }));
  }

  async read(actor: AuthenticatedUser, id: string): Promise<Payslip> {
    const row = await this.tenant.db.payslip.findFirst({
      where: {
        id,
        ...(actor.permissions.has('payroll.view')
          ? {}
          : { userId: actor.id, run: { status: 'approved' } }),
      },
      select: {
        ...PAYSLIP_SELECT,
        run: { select: { month: true, status: true, approvedAt: true } },
      },
    });
    if (!row) throw new ApiException('NOT_FOUND');
    return {
      ...toPayslipParts(row),
      month: row.run.month,
      status: row.run.status,
      approvedAt: row.run.approvedAt?.toISOString() ?? null,
      own: row.userId === actor.id,
    };
  }

  async pdf(actor: AuthenticatedUser, id: string, locale: Locale): Promise<PayrollFile> {
    await this.limit(actor);
    const stored = await this.read(actor, id);
    const payslip = isDemoRequest() ? (inLanguage(stored, locale) as Payslip) : stored;
    const { employeeNumber } = payslip.snapshot;
    return {
      name: `payslip-${payslip.month}-${employeeNumber}.pdf`,
      content: writePayslipPdf(payslip, locale),
    };
  }

  /** The accountant's Excel summary of a month. */
  async excel(actor: AuthenticatedUser, runId: string, locale: Locale): Promise<PayrollFile> {
    await this.limit(actor);
    const run = await this.runs.read(runId);
    const content = await writePayrollExcel(run, locale);
    await auditPayroll(this.tenant.db, {
      actorId: actor.id,
      action: 'payroll.exported',
      about: run.month,
      at: this.clock.now(),
    });
    return { name: `payroll-${run.month}.xlsx`, content };
  }

  private async limit(actor: AuthenticatedUser): Promise<void> {
    const rate = await this.limiter.hit(`payroll-file:${actor.id}`, FILE_RULE);
    if (!rate.allowed) throw new ApiException('RATE_LIMITED', undefined, rate.retryAfterSeconds);
  }
}
