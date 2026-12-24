// The sample company's payroll: salaries once, and an approved run for each of the last two finished months. Only adds
// what is missing, through the same service as everybody else: an approved run is never touched again, so the hourly
// reset leaves it alone and a new month simply gets a new run.
import {
  addMonthsTo,
  DEFAULT_TIME_ZONE,
  isoDateInTimeZone,
  monthOf,
  PIASTERS_PER_POUND,
} from '@hrflow/shared';
import type { Clock } from '../../common/clock.js';
import { PayrollRunsService } from '../../payroll/payroll-runs.service.js';
import { runWithRequestContext } from '../../tenancy/request-context.js';
import type { TenantClient, TenantPrismaService } from '../../tenancy/tenant-prisma.service.js';
import type { DemoCompany } from './demo-company.js';
import { SAMPLE_SALARIES, TRANSPORT_NAME } from './payroll-data.js';

const OWNER_KEY = 'e8';
const FINISHED_MONTHS = [-2, -1];

async function addSalaries(db: TenantClient, { companyId, userIds }: DemoCompany, ownerId: string) {
  if ((await db.employeeSalary.count()) > 0) return;
  const people = await db.user.findMany({
    where: { id: { in: [...userIds.values()] } },
    select: { id: true, joinedOn: true },
  });
  const rows = SAMPLE_SALARIES.flatMap((sample) => {
    const person = people.find(({ id }) => id === userIds.get(sample.employeeKey));
    return person ? [{ ...sample, userId: person.id, startsOn: person.joinedOn }] : [];
  });
  const common = { companyId, createdById: ownerId };
  await db.$transaction(async (tx) => {
    await tx.employeeSalary.createMany({
      data: rows.flatMap(({ userId, startsOn, salaryPounds, raise }) => [
        { ...common, userId, startsOn, amountPiasters: salaryPounds * PIASTERS_PER_POUND },
        ...(raise
          ? [
              {
                ...{ ...common, userId, startsOn: new Date(raise.startsOn) },
                amountPiasters: raise.salaryPounds * PIASTERS_PER_POUND,
              },
            ]
          : []),
      ]),
      skipDuplicates: true,
    });
    await tx.payItem.createMany({
      data: rows.flatMap(({ userId, startsOn, transportPounds }) =>
        transportPounds
          ? [
              {
                ...{
                  ...common,
                  userId,
                  startsOn,
                  kind: 'allowance' as const,
                  name: TRANSPORT_NAME,
                },
                amountPiasters: transportPounds * PIASTERS_PER_POUND,
              },
            ]
          : [],
      ),
    });
  });
}

async function approveMonth(runs: PayrollRunsService, owner: { id: string }, month: string) {
  const id = await runs.create(owner, month);
  const run = await runs.read(id);
  for (const { userId, snapshot } of run.payslips)
    for (const day of snapshot.days.filter(({ outcome }) => outcome === 'undecided'))
      await runs.decideDay(owner, id, { userId, date: day.date, choice: 'deduct' });
  await runs.review(owner, id);
  await runs.approve(owner, id, { confirm: true });
}

/** Call it after the attendance was written. Safe to repeat; the caller makes sure only one runs at a time. */
export async function ensureDemoPayroll(
  demo: DemoCompany,
  { tenant, clock }: { tenant: TenantPrismaService; clock: Clock },
): Promise<void> {
  const ownerId = demo.userIds.get(OWNER_KEY);
  if (!ownerId) return;
  await runWithRequestContext({ companyId: demo.companyId }, async () => {
    const { db } = tenant;
    await addSalaries(db, demo, ownerId);
    const runs = new PayrollRunsService(tenant, clock);
    const current = monthOf(isoDateInTimeZone(clock.now(), DEFAULT_TIME_ZONE));
    for (const back of FINISHED_MONTHS) {
      const month = addMonthsTo(current, back);
      const existing = await db.payrollRun.findFirst({ where: { month }, select: { id: true } });
      if (!existing) await approveMonth(runs, { id: ownerId }, month);
    }
  });
}
