// "My month": the caller's own attendance, leave and deducted days. Before approval the days come from the same function
// as the payroll run, with the owner's choices for single days (never their reasons), and carry no amount; after it, everything is read from the stored payslip.
import { Injectable } from '@nestjs/common';
import { isoDateInTimeZone, monthOf, type MyMonth, type MyMonthQuery } from '@hrflow/shared';
import { toIsoDate } from '../attendance/day-status.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { Clock } from '../common/clock.js';
import {
  currentLeaveYear,
  loadLeavePerson,
  loadLeaveSetup,
  loadYearPicture,
} from '../leave/leave-account.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { loadDecisions, loadMonthSetup, loadPeopleMonth } from './payroll-facts.js';
import { PAYSLIP_SELECT, toPayslipParts } from './payroll-runs.service.js';

const EMPTY_SUMMARY = {
  attended: 0,
  late: 0,
  minutesLate: 0,
  absent: 0,
  leave: 0,
  daysOffWorked: 0,
};

@Injectable()
export class MyMonthService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly clock: Clock,
  ) {}

  async read(actor: AuthenticatedUser, query: MyMonthQuery): Promise<MyMonth> {
    const { db } = this.tenant;
    const [company, person] = await Promise.all([
      db.company.findFirstOrThrow({ select: { createdAt: true, timeZone: true } }),
      db.user.findFirstOrThrow({ where: { id: actor.id }, select: { joinedOn: true } }),
    ]);
    const currentMonth = monthOf(isoDateInTimeZone(this.clock.now(), company.timeZone));
    const started = isoDateInTimeZone(company.createdAt, company.timeZone);
    const joined = toIsoDate(person.joinedOn);
    const start: MyMonth['start'] =
      joined > started ? { on: joined, reason: 'joined' } : { on: started, reason: 'company' };
    const firstMonth = monthOf(start.on) < currentMonth ? monthOf(start.on) : currentMonth;
    const month = query.month ?? currentMonth;
    if (month < firstMonth || month > currentMonth)
      throw new ApiException('VALIDATION_FAILED', { month: 'invalid' });
    const [leave, own] = await Promise.all([this.leave(actor.id), this.days(actor.id, month)]);
    return { month, firstMonth, start, currentMonth, leave, ...own };
  }

  private async days(
    userId: string,
    month: string,
  ): Promise<Pick<MyMonth, 'final' | 'attendance' | 'days' | 'deductedHundredths' | 'payslip'>> {
    const { db } = this.tenant;
    const approved = await db.payslip.findFirst({
      where: { userId, run: { month, status: 'approved' } },
      select: PAYSLIP_SELECT,
    });
    if (approved) {
      const { id, snapshot, lines, netPiasters } = toPayslipParts(approved);
      return {
        final: true,
        attendance: snapshot.attendance,
        days: snapshot.days,
        deductedHundredths: snapshot.deductedHundredths,
        payslip: { id, netPiasters, lines },
      };
    }
    const setup = await loadMonthSetup(db, month, this.clock.now());
    const [run, decisions] = await Promise.all([
      db.payrollRun.findFirst({ where: { month }, select: { status: true } }),
      loadDecisions(db, { userId, run: { month } }),
    ]);
    const [found] = await loadPeopleMonth(db, setup, { userIds: [userId], decisions });
    // Approved without a payslip for this person (no salary was entered): final, and nothing was deducted.
    if (run?.status === 'approved')
      return {
        ...{ final: true, attendance: found?.month.summary ?? EMPTY_SUMMARY },
        ...{ days: [], deductedHundredths: 0, payslip: null },
      };
    return {
      final: false,
      attendance: found?.month.summary ?? EMPTY_SUMMARY,
      days: found?.month.days ?? [],
      deductedHundredths: found?.month.deductedHundredths ?? 0,
      payslip: null,
    };
  }

  private async leave(userId: string): Promise<MyMonth['leave']> {
    const { db } = this.tenant;
    const [setup, person] = await Promise.all([loadLeaveSetup(db), loadLeavePerson(db, userId)]);
    const year = currentLeaveYear(setup, isoDateInTimeZone(this.clock.now(), setup.timeZone));
    const [{ balances }, pending] = await Promise.all([
      loadYearPicture(db, userId, setup, person, year),
      db.leaveRequestYear.findMany({
        where: { year, request: { userId, status: 'pending' } },
        select: { days: true, request: { select: { leaveType: { select: { key: true } } } } },
      }),
    ]);
    const waiting = (type: string) =>
      pending
        .filter((row) => row.request.leaveType.key === type)
        .reduce((sum, row) => sum + row.days, 0);
    return balances
      .map(({ type, usedDays, remainingDays }) => ({
        type,
        used: usedDays,
        remaining: remainingDays,
        pending: waiting(type),
      }))
      .filter((row) => row.remaining !== null || row.used > 0 || row.pending > 0);
  }
}
