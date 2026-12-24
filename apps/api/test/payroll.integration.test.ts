// Payroll end to end on the real database: who may read and change it, salaries with their history, the monthly run
// and its lock, two runs at once, what a payslip keeps, and leave decided after the month was approved.
import type { MockInstance } from 'vitest';
import {
  DEFAULT_PAYROLL_SETTINGS,
  isWorkingDay,
  listDatesInRange,
  type AuditPage,
  type LeaveTypeKey,
  type MyMonth,
  type MyPayslips,
  type NotificationList,
  type PayrollPerson,
  type PayrollRun,
  type PayrollRunList,
  type PermissionKey,
  type RequestStatus,
  type RoleSummary,
  type SessionUser,
} from '@hrflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  addPerson,
  adminOf,
  backdateCompany,
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const DECEMBER_2 = new Date('2026-12-02T10:00:00Z');
const JANUARY_2 = new Date('2027-01-02T10:00:00Z');
const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' };
const CALENDAR = { workingWeekdays: [0, 1, 2, 3, 4], holidays: [] };
const POUND = 100;

let testApp: TestApp;
let now: MockInstance<Clock['now']>;
let company: SignedInCompany;
let companyId: string;
let owner: SignedInPerson;
let employee: SignedInPerson;

const auth = ({ token }: SignedInPerson) => ({ Authorization: `Bearer ${token}` });
const get = (person: SignedInPerson, path: string) =>
  testApp.http.get(`/api${path}`).set(auth(person));
const send = (
  person: SignedInPerson,
  method: 'post' | 'put' | 'delete',
  path: string,
  body: object = {},
) => testApp.http[method](`/api${path}`).set(auth(person)).send(body);

async function present(person: SignedInPerson, span = NOVEMBER, except: string[] = []) {
  await testApp.prisma.attendance.createMany({
    data: listDatesInRange(span.from, span.to)
      .filter((date) => isWorkingDay(date, CALENDAR) && !except.includes(date))
      .map((date) => ({
        ...{ companyId, userId: person.id, workDate: new Date(date), status: 'present' as const },
        checkInAt: new Date(`${date}T07:00:00Z`),
      })),
  });
}

let codes = 0;
async function leave(
  person: SignedInPerson,
  type: LeaveTypeKey,
  status: RequestStatus,
  date: string,
  overrides: { lateNotice?: boolean; days?: number } = {},
) {
  const leaveType = await testApp.prisma.leaveType.findFirstOrThrow({
    where: { companyId, key: type },
  });
  codes += 1;
  const days = overrides.days ?? 1;
  return testApp.prisma.leaveRequest.create({
    data: {
      ...{ companyId, userId: person.id, leaveTypeId: leaveType.id, code: `R-${String(codes)}` },
      ...{ startDate: new Date(date), endDate: new Date(date), workingDays: days, reason: 'Test' },
      ...{ status, submittedAt: new Date('2026-10-20T08:00:00Z') },
      lateNotice: overrides.lateNotice ?? false,
      years: { create: [{ companyId, year: 2026, days }] },
    },
  });
}

const setSalary = (person: SignedInPerson, pounds: number, startsOn = '2026-01-01') =>
  send(owner, 'post', `/payroll/people/${person.id}/salaries`, {
    amountPiasters: pounds * POUND,
    startsOn,
  }).expect(201);

async function start(month = '2026-11'): Promise<PayrollRun> {
  return (await send(owner, 'post', '/payroll/runs', { month }).expect(201)).body as PayrollRun;
}
const read = async (id: string) =>
  (await get(owner, `/payroll/runs/${id}`).expect(200)).body as PayrollRun;
async function approve(id: string): Promise<PayrollRun> {
  await send(owner, 'post', `/payroll/runs/${id}/review`).expect(200);
  const response = await send(owner, 'post', `/payroll/runs/${id}/approve`, { confirm: true });
  expect(response.status).toBe(200);
  return response.body as PayrollRun;
}
const payslipOf = (run: PayrollRun, person: SignedInPerson) => {
  const found = run.payslips.find(({ userId }) => userId === person.id);
  if (!found) throw new Error('No payslip');
  return found;
};

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now');
});
beforeEach(async () => {
  now.mockRestore();
  company = await signUpCompany(testApp, { companyName: 'Payroll Co' });
  companyId = company.session.user.company.id;
  owner = adminOf(company);
  employee = await addPerson(testApp, company, 'employee');
  await backdateCompany(testApp, company);
  await testApp.prisma.user.update({
    where: { id: owner.id },
    data: { joinedOn: new Date('2026-01-01') },
  });
  now = vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(DECEMBER_2);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('payroll permissions', () => {
  const sessionOf = async (person: SignedInPerson) =>
    (await get(person, '/auth/me').expect(200)).body as SessionUser;
  const payrollOf = async (person: SignedInPerson) =>
    (await sessionOf(person)).permissions.filter((key) => key.startsWith('payroll.')).sort();

  it('belong to the owner alone by default, on every route', async () => {
    const people = [
      employee,
      await addPerson(testApp, company, 'manager'),
      await addPerson(testApp, company, 'admin'),
    ];
    await setSalary(employee, 10_000);
    const { id } = await start();
    expect(await payrollOf(owner)).toEqual(['payroll.manage', 'payroll.view']);
    const person = `/payroll/people/${employee.id}`;
    const row = crypto.randomUUID();
    for (const other of people) {
      expect(await payrollOf(other)).toEqual([]);
      for (const path of [
        '/payroll/settings',
        '/payroll/people',
        person,
        '/payroll/runs',
        `/payroll/runs/${id}`,
        `/payroll/runs/${id}/export?locale=en`,
      ])
        await get(other, path).expect(403);
      for (const [method, path] of [
        ['put', '/payroll/settings'],
        ['post', `${person}/salaries`],
        ['delete', `${person}/salaries/${row}`],
        ['post', `${person}/items`],
        ['put', `${person}/items/${row}/end`],
        ['delete', `${person}/items/${row}`],
        ['put', `${person}/leaving-date`],
        ['post', '/payroll/runs'],
        ['delete', `/payroll/runs/${id}`],
        ['post', `/payroll/runs/${id}/recalculate`],
        ['post', `/payroll/runs/${id}/review`],
        ['post', `/payroll/runs/${id}/reopen`],
        ['post', `/payroll/runs/${id}/approve`],
        ['put', `/payroll/runs/${id}/days`],
        ['put', `/payroll/runs/${id}/manual`],
        ['post', `/payroll/runs/${id}/adjustments`],
        ['delete', `/payroll/runs/${id}/adjustments/${row}`],
        ['post', `/payroll/runs/${id}/suggestions`],
      ] as const)
        await send(other, method, path).expect(403);
    }
  });

  const grant = async (by: SignedInPerson, roleKey: string, add: PermissionKey[]) => {
    const roles = (await get(by, '/roles').expect(200)).body as RoleSummary[];
    const role = roles.find(({ key }) => key === roleKey);
    return send(by, 'put', '/roles/permissions', {
      roles: [{ roleId: role?.id, permissions: [...(role?.permissions ?? []), ...add] }],
    });
  };

  it('can be opened to admins by the owner only, and never to managers or employees', async () => {
    const admin = await addPerson(testApp, company, 'admin');
    const editable = async (person: SignedInPerson) =>
      ((await get(person, '/roles').expect(200)).body as RoleSummary[])
        .filter(({ payrollEditable }) => payrollEditable)
        .map(({ key }) => key);
    expect([await editable(owner), await editable(admin)]).toEqual([['admin'], []]);
    expect((await grant(admin, 'admin', ['payroll.view'])).status).toBe(403);
    for (const role of ['employee', 'manager'])
      expect((await grant(owner, role, ['payroll.view'])).status).toBe(403);
    expect((await grant(owner, 'admin', ['payroll.view'])).status).toBe(200);
    await get(admin, '/payroll/people').expect(200);
    await send(admin, 'post', '/payroll/runs', { month: '2026-11' }).expect(403);
  });

  it('a grant written into the database by hand gives a manager nothing', async () => {
    const manager = await addPerson(testApp, company, 'manager');
    const role = await testApp.prisma.role.findFirstOrThrow({
      where: { companyId, key: 'manager' },
    });
    await testApp.prisma.rolePermission.create({
      data: { companyId, roleId: role.id, permissionKey: 'payroll.view' },
    });
    expect(await payrollOf(manager)).toEqual([]);
    await get(manager, '/payroll/people').expect(403);
  });

  it('nothing outside payroll carries a salary, and the log has no amount', async () => {
    const admin = await addPerson(testApp, company, 'admin');
    await setSalary(employee, 54_321);
    await present(employee);
    const { id } = await start();
    await approve(id);
    for (const path of [
      '/employees?q=employee',
      `/reports/attendance?range=30`,
      '/audit',
      '/notifications',
    ])
      expect(JSON.stringify((await get(admin, path).expect(200)).body)).not.toMatch(/54[,.]?321/);
    const log = (await get(admin, '/audit?entity=payroll').expect(200)).body as AuditPage;
    expect(log.items.map(({ action }) => action).sort()).toEqual([
      'payroll.run_approved',
      'payroll.run_created',
      'payroll.run_reviewed',
      'payroll.salary_changed',
    ]);
    const salary = log.items.find(({ action }) => action === 'payroll.salary_changed');
    expect(salary?.subject?.name?.en).toBe('employee');
    const stored = await testApp.prisma.auditLog.findMany({
      where: { companyId, entityType: 'payroll' },
    });
    expect(JSON.stringify(stored)).not.toContain('54321');
    const notices = (await get(employee, '/notifications').expect(200)).body as NotificationList;
    expect(notices.items[0]).toMatchObject({
      messageKey: 'payroll.payslipReady',
      params: { month: '2026-11' },
    });
  });

  it("another company's people, runs and payslips are not found", async () => {
    await setSalary(employee, 10_000);
    const run = await start();
    now.mockRestore();
    const stranger = adminOf(await signUpCompany(testApp, { companyName: 'Elsewhere' }));
    const payslip = payslipOf(run, employee).id;
    for (const path of [
      `/payroll/people/${employee.id}`,
      `/payroll/runs/${run.id}`,
      `/payroll/runs/${run.id}/export?locale=ar`,
      `/payslips/${payslip}`,
      `/payslips/${payslip}/pdf?locale=ar`,
    ])
      await get(stranger, path).expect(404);
    await send(stranger, 'post', `/payroll/people/${employee.id}/salaries`, {
      ...{ amountPiasters: 1, startsOn: '2026-12-01' },
    }).expect(404);
    await send(stranger, 'post', `/payroll/runs/${run.id}/review`).expect(404);
    const list = (await get(stranger, '/payroll/runs').expect(200)).body as PayrollRunList;
    expect(list.runs).toEqual([]);
  });
});

describe('salaries', () => {
  it('keep their history, and a change never reaches an approved month', async () => {
    await setSalary(employee, 10_000);
    await present(employee);
    const { id } = await start();
    const before = await approve(id);
    const change = (startsOn: string) =>
      send(owner, 'post', `/payroll/people/${employee.id}/salaries`, {
        ...{ amountPiasters: 2_000_000, startsOn },
      });
    expect((await change('2026-11-30')).body).toMatchObject({ code: 'PAYROLL_LOCKED' });
    const person = (await change('2026-12-01').expect(201)).body as PayrollPerson;
    expect(person).toMatchObject({ openFrom: '2026-12-01' });
    expect(person.salaries.map((row) => [row.startsOn, row.amountPiasters, row.removable])).toEqual(
      [
        ['2026-12-01', 2_000_000, true],
        ['2026-01-01', 1_000_000, false],
      ],
    );
    await send(
      owner,
      'delete',
      `/payroll/people/${employee.id}/salaries/${person.salaries[1]?.id ?? ''}`,
    ).expect(409);
    expect((await read(id)).payslips).toEqual(before.payslips);
  });

  it('monthly items end on a date and are paid until then', async () => {
    await setSalary(employee, 10_000);
    await present(employee);
    const path = `/payroll/people/${employee.id}/items`;
    const added = (
      await send(owner, 'post', path, {
        ...{ kind: 'allowance', name: 'Transport', amountPiasters: 90_000, startsOn: '2026-01-01' },
      }).expect(201)
    ).body as PayrollPerson;
    await send(owner, 'put', `${path}/${added.items[0]?.id ?? ''}/end`, {
      endsOn: '2025-12-31',
    }).expect(400);
    await send(owner, 'put', `${path}/${added.items[0]?.id ?? ''}/end`, {
      endsOn: '2026-11-10',
    }).expect(200);
    expect(payslipOf(await start(), employee).lines.at(-1)).toMatchObject({
      ...{ kind: 'allowance', amountPiasters: 30_000 },
    });
  });

  it.each([
    [{ amountPiasters: 10.5, startsOn: '2026-12-01' }],
    [{ amountPiasters: -100, startsOn: '2026-12-01' }],
    [{ amountPiasters: 0, startsOn: '2026-12-01' }],
    [{ amountPiasters: 1_000_000_001, startsOn: '2026-12-01' }],
  ])('refuse %j', async (body) => {
    await send(owner, 'post', `/payroll/people/${employee.id}/salaries`, body).expect(400);
  });
});

describe('the monthly run', () => {
  beforeEach(async () => {
    await setSalary(employee, 12_000);
  });

  it('pays joiners and leavers for their days, and nobody outside the month', async () => {
    const [joiner, leaver, gone, later] = await Promise.all(
      [1, 2, 3, 4].map(() => addPerson(testApp, company, 'employee')),
    );
    if (!joiner || !leaver || !gone || !later) throw new Error('missing');
    const set = (person: SignedInPerson, data: object) =>
      testApp.prisma.user.update({ where: { id: person.id }, data });
    await set(joiner, { joinedOn: new Date('2026-11-16') });
    await set(later, { joinedOn: new Date('2026-12-01') });
    await set(gone, { status: 'inactive', leftOn: new Date('2026-10-31') });
    for (const person of [joiner, leaver, gone, later]) await setSalary(person, 12_000);
    await send(owner, 'put', `/payroll/people/${leaver.id}/leaving-date`, {
      leftOn: '2026-11-10',
    }).expect(200);
    await present(employee);
    await present(joiner);
    await present(leaver);
    const run = await start();
    expect(run.payslips.map(({ userId }) => userId).sort()).toEqual(
      [employee.id, joiner.id, leaver.id].sort(),
    );
    expect(payslipOf(run, employee).netPiasters).toBe(12_000 * POUND);
    expect(payslipOf(run, joiner).netPiasters).toBe(6_000 * POUND);
    expect(payslipOf(run, leaver).netPiasters).toBe(4_000 * POUND);
    expect(run.withoutSalary.map(({ id }) => id)).toEqual([owner.id]);
  });

  it('deactivating somebody sets their last day, and coming back clears it', async () => {
    const leftOn = async () =>
      ((await get(owner, `/payroll/people/${employee.id}`)).body as PayrollPerson).leftOn;
    await send(owner, 'post', `/employees/${employee.id}/deactivate`).expect(200);
    expect(await leftOn()).toBe('2026-12-02');
    await send(owner, 'post', `/employees/${employee.id}/activate`).expect(200);
    expect(await leftOn()).toBeNull();
  });

  it('two starts at the same moment make one run', async () => {
    const results = await Promise.all(
      [1, 2, 3].map(() => send(owner, 'post', '/payroll/runs', { month: '2026-11' })),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
    expect(results.find(({ status }) => status === 409)?.body).toMatchObject({
      code: 'PAYROLL_RUN_EXISTS',
    });
    expect(await testApp.prisma.payrollRun.count({ where: { companyId } })).toBe(1);
    await expect(
      testApp.prisma.payrollRun.create({
        data: { companyId, month: '2026-11', calculatedAt: DECEMBER_2 },
      }),
    ).rejects.toThrow();
  });

  it('refuses a month to come, and approves only a month that is over', async () => {
    await send(owner, 'post', '/payroll/runs', { month: '2027-01' }).expect(400);
    const { id } = await start('2026-12');
    await send(owner, 'post', `/payroll/runs/${id}/review`).expect(200);
    const refused = await send(owner, 'post', `/payroll/runs/${id}/approve`, { confirm: true });
    expect(refused.body).toMatchObject({ code: 'PAYROLL_MONTH_OPEN' });
  });

  it('goes draft, review, approved; a draft edit needs a draft, and warnings a confirmation', async () => {
    await present(employee);
    const { id } = await start();
    const path = `/payroll/runs/${id}`;
    await send(owner, 'post', `${path}/approve`, { confirm: true }).expect(409);
    await send(owner, 'post', `${path}/review`).expect(200);
    expect((await send(owner, 'post', `${path}/recalculate`)).body).toMatchObject({
      code: 'PAYROLL_STATE_CHANGED',
    });
    await send(owner, 'post', `${path}/reopen`).expect(200);
    await send(owner, 'post', `${path}/review`).expect(200);
    // The owner has no salary, which is worth a second look.
    expect((await send(owner, 'post', `${path}/approve`)).body).toMatchObject({
      code: 'PAYROLL_CONFIRMATION',
    });
    await send(owner, 'post', `${path}/approve`, { confirm: true }).expect(200);
  });

  it('is outdated once attendance changes, until it is calculated again', async () => {
    const { id } = await start();
    expect(payslipOf(await read(id), employee).snapshot.deductedHundredths).toBe(2_200);
    await present(employee);
    expect((await read(id)).outdated).toBe(true);
    expect((await send(owner, 'post', `/payroll/runs/${id}/review`)).body).toMatchObject({
      code: 'PAYROLL_OUTDATED',
    });
    await send(owner, 'post', `/payroll/runs/${id}/recalculate`).expect(200);
    const again = await read(id);
    expect(again.outdated).toBe(false);
    expect(payslipOf(again, employee).netPiasters).toBe(12_000 * POUND);
  });

  it('"Don\'t deduct" needs a reason, which the employee never reads', async () => {
    await present(employee, NOVEMBER, ['2026-11-09']);
    const { id } = await start();
    const decide = (body: object) =>
      send(owner, 'put', `/payroll/runs/${id}/days`, {
        ...{ userId: employee.id, date: '2026-11-09', ...body },
      });
    await decide({ choice: 'waive' }).expect(400);
    await decide({ choice: 'waive', reason: '  ' }).expect(400);
    const run = (await decide({ choice: 'waive', reason: 'Phone was broken' }).expect(200))
      .body as PayrollRun;
    const payslip = payslipOf(run, employee);
    expect(payslip.snapshot.days).toMatchObject([{ date: '2026-11-09', outcome: 'waived' }]);
    expect(payslip).toMatchObject({
      netPiasters: 12_000 * POUND,
      waiveReasons: { '2026-11-09': 'Phone was broken' },
    });
    await decide({ date: '2026-11-10', choice: 'deduct' }).expect(404);
    await approve(id);
    const own = await get(employee, `/payslips/${payslip.id}`).expect(200);
    expect(JSON.stringify(own.body)).not.toContain('Phone was broken');
  });

  it('keeps leave asked for in time, and asks the owner about a late request', async () => {
    await present(employee, NOVEMBER, ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']);
    await leave(employee, 'annual', 'approved', '2026-11-09', { lateNotice: true });
    const inTime = await leave(employee, 'annual', 'pending', '2026-11-10');
    await leave(employee, 'annual', 'pending', '2026-11-11', { lateNotice: true });
    await leave(employee, 'annual', 'rejected', '2026-11-12');
    const { id, payslips } = await start();
    const days = payslips[0]?.snapshot.days.map(({ date, reason, outcome }) => [
      date,
      reason,
      outcome,
    ]);
    expect(days).toEqual([
      ['2026-11-10', 'pendingOnTime', 'kept'],
      ['2026-11-11', 'pendingLate', 'undecided'],
      ['2026-11-12', 'rejectedLeave', 'deducted'],
    ]);
    expect((await send(owner, 'post', `/payroll/runs/${id}/review`)).body).toMatchObject({
      code: 'PAYROLL_UNDECIDED_DAYS',
    });
    const decide = (date: string) =>
      send(owner, 'put', `/payroll/runs/${id}/days`, {
        ...{ userId: employee.id, date, choice: 'deduct' },
      });
    await decide('2026-11-10').expect(404);
    await decide('2026-11-11').expect(200);
    const run = await approve(id);
    expect(payslipOf(run, employee)).toMatchObject({
      netPiasters: (12_000 - 800) * POUND,
      snapshot: { deductedHundredths: 200 },
    });
    const stored = await testApp.prisma.leaveRequest.findUniqueOrThrow({
      where: { id: inTime.id },
    });
    expect(stored.status).toBe('pending');
  });

  it('asks the owner when the balance does not cover a pending request', async () => {
    await present(employee, NOVEMBER, ['2026-11-10']);
    await leave(employee, 'annual', 'pending', '2026-11-10', { days: 90 });
    const { payslips } = await start();
    expect(payslips[0]?.snapshot.days).toMatchObject([
      { reason: 'pendingNoBalance', outcome: 'undecided' },
    ]);
  });

  it('takes tax and insurance as typed, and a net below zero is zero with a warning', async () => {
    await present(employee);
    const { id } = await start();
    const manual = (taxPiasters: number | null) =>
      send(owner, 'put', `/payroll/runs/${id}/manual`, {
        ...{ userId: employee.id, taxPiasters, insurancePiasters: 50_000 },
      });
    await manual(-1).expect(400);
    let run = (await manual(null).expect(200)).body as PayrollRun;
    expect(payslipOf(run, employee)).toMatchObject({ netPiasters: 1_150_000, taxPiasters: null });
    run = (await manual(1_200_000).expect(200)).body as PayrollRun;
    expect(payslipOf(run, employee)).toMatchObject({
      ...{ netPiasters: 0, shortfallPiasters: 50_000 },
      snapshot: { warnings: ['netBelowZero'] },
    });
  });

  it('settings change the calculation of open months only', async () => {
    await present(employee, NOVEMBER, ['2026-11-09']);
    const { id } = await start();
    const settings = { ...DEFAULT_PAYROLL_SETTINGS, dailyRate: 'working', rounding: 'pound' };
    await send(owner, 'put', '/payroll/settings', { ...settings, dailyRate: 'weekly' }).expect(400);
    await send(owner, 'put', '/payroll/settings', settings).expect(200);
    await send(owner, 'post', `/payroll/runs/${id}/recalculate`).expect(200);
    // 12,000 ÷ 22 working days is 545.45, and the net is rounded to a pound.
    const run = await approve(id);
    expect(payslipOf(run, employee).netPiasters).toBe(11_455 * POUND);
    await send(owner, 'put', '/payroll/settings', DEFAULT_PAYROLL_SETTINGS).expect(200);
    expect((await read(id)).payslips).toEqual(run.payslips);
  });
});

describe('an approved run', () => {
  let run: PayrollRun;
  beforeEach(async () => {
    await setSalary(employee, 12_000);
    await present(employee, NOVEMBER, ['2026-11-09']);
    const { id } = await start();
    await send(owner, 'post', `/payroll/runs/${id}/adjustments`, {
      ...{ userId: employee.id, amountPiasters: 5_000, reason: 'Bonus' },
    }).expect(201);
    run = await approve(id);
  });

  it('refuses every change through the API', async () => {
    const path = `/payroll/runs/${run.id}`;
    const { id: userId } = employee;
    for (const [method, action, body] of [
      ['delete', '', {}],
      ['post', '/recalculate', {}],
      ['post', '/review', {}],
      ['post', '/reopen', {}],
      ['post', '/approve', { confirm: true }],
      ['put', '/days', { userId, date: '2026-11-09', choice: 'reset' }],
      ['put', '/manual', { userId, taxPiasters: 1, insurancePiasters: null }],
      ['post', '/adjustments', { userId, amountPiasters: 1, reason: 'More' }],
      ['delete', `/adjustments/${payslipOf(run, employee).adjustments[0]?.id ?? ''}`, {}],
    ] as const)
      expect((await send(owner, method, `${path}${action}`, body)).body).toMatchObject({
        code: 'PAYROLL_LOCKED',
      });
    expect(await read(run.id)).toEqual(run);
  });

  it('refuses every change in the database too', async () => {
    const { prisma } = testApp;
    const where = { runId: run.id };
    const payslipId = payslipOf(run, employee).id;
    const child = { companyId, runId: run.id, userId: employee.id };
    const attempts: (() => Promise<unknown>)[] = [
      () =>
        prisma.payrollRun.update({
          where: { id: run.id },
          data: { status: 'draft', approvedAt: null },
        }),
      () => prisma.payrollRun.delete({ where: { id: run.id } }),
      () => prisma.payslip.updateMany({ where, data: { netPiasters: 1 } }),
      () => prisma.payslip.deleteMany({ where }),
      () => prisma.payslipLine.updateMany({ where: { payslipId }, data: { amountPiasters: 1 } }),
      () => prisma.payslipLine.deleteMany({ where: { payslipId } }),
      () =>
        prisma.payslipLine.create({
          data: {
            companyId,
            payslipId,
            position: 99,
            kind: 'base',
            amountPiasters: 1,
            details: {},
          },
        }),
      () => prisma.payrollAdjustment.deleteMany({ where }),
      () => prisma.payrollAdjustment.create({ data: { ...child, amountPiasters: 1, reason: 'x' } }),
      () => prisma.payrollManualFields.create({ data: { ...child, taxPiasters: 1 } }),
      () =>
        prisma.payrollDayDecision.create({
          data: { ...child, date: new Date('2026-11-09'), choice: 'deduct' },
        }),
      () => prisma.user.delete({ where: { id: employee.id } }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow();
    expect(await read(run.id)).toEqual(run);
  });

  it('keeps the payslip and its PDF whatever changes afterwards', async () => {
    const { id } = payslipOf(run, employee);
    const file = async () =>
      ((await get(employee, `/payslips/${id}/pdf?locale=en`).expect(200)).body as Buffer).toString(
        'latin1',
      );
    const [page, pdf] = [(await get(employee, `/payslips/${id}`)).body as unknown, await file()];
    const { prisma } = testApp;
    const department = await prisma.department.findFirstOrThrow({ where: { companyId } });
    await prisma.user.update({
      where: { id: employee.id },
      data: { nameAr: 'اسم آخر', nameEn: 'Renamed', jobTitle: 'Boss', departmentId: department.id },
    });
    await prisma.company.update({
      where: { id: companyId },
      data: { nameEn: 'Renamed Co', payrollSettings: { dailyRate: 'calendar' } },
    });
    await prisma.attendance.deleteMany({ where: { userId: employee.id } });
    await setSalary(employee, 99_000, '2026-12-01');
    expect((await get(employee, `/payslips/${id}`)).body).toEqual(page);
    // A second later, so that a file dated by its download would differ.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect((await file()) === pdf).toBe(true);
  });

  it('goes away only with its company', async () => {
    await testApp.prisma.company.delete({ where: { id: companyId } });
    expect(await testApp.prisma.payrollRun.count({ where: { id: run.id } })).toBe(0);
  });
});

describe('payslips and My month', () => {
  const month = async (person: SignedInPerson, value = '2026-11') =>
    (await get(person, `/me/month?month=${value}`).expect(200)).body as MyMonth;

  it('show the same days as payroll, amounts only after approval, and only your own', async () => {
    const colleague = await addPerson(testApp, company, 'employee');
    const manager = await addPerson(testApp, company, 'manager');
    await testApp.prisma.user.update({
      where: { id: employee.id },
      data: { managerId: manager.id },
    });
    await setSalary(employee, 12_000);
    await present(employee, NOVEMBER, ['2026-11-09', '2026-11-10', '2026-11-11']);
    await leave(employee, 'unpaid', 'approved', '2026-11-10');
    await leave(employee, 'annual', 'pending', '2026-11-11');
    const draft = await start();
    const payslip = payslipOf(draft, employee);
    const open = await month(employee);
    expect(open).toMatchObject({ final: false, payslip: null });
    expect(open.days).toEqual(payslip.snapshot.days);
    expect(open.attendance).toEqual(payslip.snapshot.attendance);
    expect(open.deductedHundredths).toBe(payslip.snapshot.deductedHundredths);
    expect(JSON.stringify(open)).not.toContain('Piasters');
    for (const person of [employee, colleague, manager]) {
      await get(person, `/payslips/${payslip.id}`).expect(404);
      await get(person, `/payslips/${payslip.id}/pdf?locale=ar`).expect(404);
      expect((await get(person, '/me/payslips').expect(200)).body).toEqual([]);
    }

    const approved = payslipOf(await approve(draft.id), employee);
    const closed = await month(employee);
    expect(closed).toMatchObject({
      final: true,
      days: open.days,
      payslip: { id: approved.id, netPiasters: 1_120_000, lines: approved.lines },
    });
    const mine = (await get(employee, '/me/payslips').expect(200)).body as MyPayslips;
    expect(mine).toEqual([{ id: approved.id, month: '2026-11', netPiasters: 1_120_000 }]);
    for (const locale of ['ar', 'en']) {
      const pdf = await get(employee, `/payslips/${approved.id}/pdf?locale=${locale}`).expect(200);
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    }
    for (const person of [colleague, manager]) {
      await get(person, `/payslips/${approved.id}`).expect(404);
      await get(person, `/payslips/${approved.id}/pdf?locale=ar`).expect(404);
      expect((await month(person)).payslip).toBeNull();
    }
    await get(owner, `/payslips/${approved.id}`).expect(200);
  });

  it('never disagree about a day the owner decided, and keep the reason to the owner', async () => {
    await setSalary(employee, 12_000);
    await present(employee, NOVEMBER, ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']);
    await leave(employee, 'annual', 'pending', '2026-11-11', { lateNotice: true });
    await leave(employee, 'annual', 'pending', '2026-11-12', { lateNotice: true });
    const { id } = await start();
    const outcomes = ({ days }: { days: MyMonth['days'] }) => days.map(({ outcome }) => outcome);
    const compare = async () => {
      const { snapshot } = payslipOf(await read(id), employee);
      const own = await month(employee);
      expect(own.days).toEqual(snapshot.days);
      expect(own.deductedHundredths).toBe(snapshot.deductedHundredths);
      expect(JSON.stringify(own)).not.toMatch(/Phone was broken|reason":"Phone|waive[RC]/);
      return own;
    };
    expect(outcomes(await compare())).toEqual(['deducted', 'deducted', 'undecided', 'undecided']);
    const decide = (date: string, choice: object) =>
      send(owner, 'put', `/payroll/runs/${id}/days`, {
        ...{ userId: employee.id, date, ...choice },
      }).expect(200);
    await decide('2026-11-09', { choice: 'waive', reason: 'Phone was broken' });
    await decide('2026-11-11', { choice: 'waive', reason: 'Phone was broken' });
    await decide('2026-11-12', { choice: 'deduct' });
    const decided = await compare();
    expect(decided).toMatchObject({ final: false, payslip: null, deductedHundredths: 200 });
    expect(outcomes(decided)).toEqual(['waived', 'deducted', 'waived', 'deducted']);
    await decide('2026-11-09', { choice: 'reset' });
    expect(outcomes(await compare())).toEqual(['deducted', 'deducted', 'waived', 'deducted']);
    await approve(id);
    expect(await compare()).toMatchObject({ final: true, deductedHundredths: 300 });
  });

  it('says why nothing is earlier: the company started, or the person joined', async () => {
    const joined = (date: string) =>
      testApp.prisma.user.update({
        where: { id: employee.id },
        data: { joinedOn: new Date(date) },
      });
    await joined('2020-01-01');
    expect((await month(employee)).start.reason).toBe('company');
    await joined('2026-11-10');
    expect(await month(employee)).toMatchObject({
      firstMonth: '2026-11',
      start: { on: '2026-11-10', reason: 'joined' },
    });
  });

  it('counts leave used, remaining and pending, and only lists months since the start', async () => {
    await leave(employee, 'annual', 'pending', '2026-12-20');
    const december = await month(employee, '2026-12');
    expect(december.currentMonth).toBe('2026-12');
    expect(december.leave.find(({ type }) => type === 'annual')).toMatchObject({ pending: 1 });
    await get(employee, '/me/month?month=2027-01').expect(400);
    await get(employee, '/me/month?month=2020-01').expect(400);
  });

  it('exports the month for the accountant', async () => {
    await setSalary(employee, 12_000);
    const { id } = await start();
    const file = await get(owner, `/payroll/runs/${id}/export?locale=ar`).buffer(true).expect(200);
    expect(file.headers['content-type']).toContain('spreadsheetml');
    expect(file.headers['content-disposition']).toContain('payroll-2026-11.xlsx');
  });
});

describe('leave decided after the month was approved', () => {
  const decide = async (id: string, status: 'approved' | 'rejected') =>
    testApp.prisma.leaveRequest.update({
      where: { id },
      data: { status, decidedAt: new Date('2026-12-05T09:00:00Z') },
    });

  it('becomes a suggestion the owner adds or ignores, once', async () => {
    await setSalary(employee, 12_000);
    await present(employee, NOVEMBER, ['2026-11-09', '2026-11-10', '2026-11-11']);
    const keptDay = await leave(employee, 'annual', 'pending', '2026-11-09');
    const lateDay = await leave(employee, 'annual', 'pending', '2026-11-10', { lateNotice: true });
    const { id } = await start();
    await send(owner, 'put', `/payroll/runs/${id}/days`, {
      ...{ userId: employee.id, date: '2026-11-10', choice: 'deduct' },
    }).expect(200);
    await approve(id);
    await decide(keptDay.id, 'rejected');
    await decide(lateDay.id, 'approved');
    // A sick note for the day nobody asked for, approved in December.
    const sick = await leave(employee, 'sick', 'pending', '2026-11-11');
    await decide(sick.id, 'approved');

    now.mockReturnValue(JANUARY_2);
    await present(employee, { from: '2026-12-01', to: '2026-12-31' });
    let december = await start('2026-12');
    const amounts = new Map(december.suggestions.map((row) => [row.requestId, row.amountPiasters]));
    expect([keptDay, lateDay, sick].map((row) => amounts.get(row.id))).toEqual([
      -40_000, 40_000, 40_000,
    ]);
    const answer = (requestId: string, action: 'add' | 'ignore') =>
      send(owner, 'post', `/payroll/runs/${december.id}/suggestions`, {
        ...{ runId: id, requestId, action, reason: 'November leave' },
      });
    await answer(lateDay.id, 'add').expect(200);
    december = (await answer(keptDay.id, 'ignore').expect(200)).body as PayrollRun;
    expect(december.suggestions.map(({ requestId }) => requestId)).toEqual([sick.id]);
    await answer(lateDay.id, 'add').expect(404);
    expect(payslipOf(december, employee)).toMatchObject({
      netPiasters: 1_240_000,
      adjustments: [{ amountPiasters: 40_000, reason: 'November leave' }],
    });
  });
});
