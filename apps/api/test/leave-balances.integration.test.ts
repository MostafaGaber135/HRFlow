// Balances that follow the calendar and never hide a debt: a holiday added, moved or deleted counts leave again
// (BUG-H1), a manual adjustment cannot take the available balance below zero (BUG-K1), a first year shows how it
// was worked out (BUG-E4), and approvers see what a request does to the balance.
import type {
  ApiError,
  Holiday,
  LeaveAccountView,
  LeaveBalanceReport,
  LeaveOverview,
  LeaveRequestDetail,
  MyLeaveBalances,
  PendingApprovals,
  CompanySettings,
} from '@hrflow/shared';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  addPerson,
  adminOf,
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const MONDAY = new Date('2026-12-14T06:52:10Z');
/** A Tuesday inside the leave below. */
const TUESDAY = '2026-12-22';
const AFTER_THE_LEAVE = new Date('2026-12-28T06:52:10Z');
let now: MockInstance<Clock['now']>;
let testApp: TestApp;
let company: SignedInCompany;
let admin: SignedInPerson;
let person: SignedInPerson;

const as = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const read = async <Body>(who: SignedInPerson, path: string) =>
  (await testApp.http.get(`/api${path}`).set(as(who)).expect(200)).body as Body;
const balances = () => read<MyLeaveBalances>(person, '/leave/balances');
const available = async () => (await balances()).account.available;
const detail = (id: string) => read<LeaveRequestDetail>(person, `/leave/requests/${id}`);
const addHoliday = async (from: string) =>
  (
    (
      await testApp.http
        .post('/api/holidays')
        .set(as(admin))
        .send({ from, nameAr: 'عطلة', nameEn: 'Day off' })
        .expect(201)
    ).body as Holiday[]
  )[0]?.id ?? '';
const removeHoliday = (id: string, query = '') =>
  testApp.http.delete(`/api/holidays/${id}${query}`).set(as(admin));
const moveHoliday = (id: string, date: string, query = '') =>
  testApp.http
    .put(`/api/holidays/${id}${query}`)
    .set(as(admin))
    .send({ date, nameAr: 'عطلة', nameEn: 'Day off', kind: 'company' });
const adjust = (days: number, year = 2026) =>
  testApp.http
    .post(`/api/employees/${person.id}/leave-account/adjustments`)
    .set(as(admin))
    .send({ year, days, reason: 'Correction' });

/** Sunday 20 to Tuesday 22 December unless changed: three working days. */
async function request(change: Record<string, string> = {}): Promise<LeaveRequestDetail> {
  const fields = { type: 'annual', from: '2026-12-20', to: TUESDAY, reason: 'Trip', ...change };
  const sent = testApp.http.post('/api/leave/requests').set(as(person)).field('intent', 'submit');
  for (const [name, value] of Object.entries(fields)) void sent.field(name, value);
  return (await sent.expect(201)).body as LeaveRequestDetail;
}
async function approved(change: Record<string, string> = {}): Promise<LeaveRequestDetail> {
  const { id } = await request(change);
  await testApp.http.post(`/api/leave/approvals/${id}/approve`).set(as(admin)).send({}).expect(200);
  return detail(id);
}
const recalculations = (entityId: string) =>
  testApp.prisma.auditLog.findMany({
    where: { entityId, action: 'leave_request.recalculated' },
    orderBy: { createdAt: 'asc' },
  });

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now');
});
beforeEach(async () => {
  now.mockReturnValue(MONDAY);
  company = await signUpCompany(testApp, { companyName: 'Balances' });
  admin = adminOf(company);
  person = await addPerson(testApp, company, 'employee');
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('BUG-H1 leave follows the calendar', () => {
  it('BUG-H1 gives the day back when a holiday is added inside approved leave, audited', async () => {
    const before = await available();
    const { id } = await approved();
    expect(await available()).toBe(before - 3);
    await addHoliday(TUESDAY);
    expect(await available()).toBe(before - 2);
    const after = await detail(id);
    expect(after).toMatchObject({ days: 2, status: 'approved' });
    expect(after.history.map(({ event }) => event)).toContain('recalculated');
    const report = await read<LeaveBalanceReport>(admin, '/reports/leave-balances');
    expect(report.rows.find((row) => row.employee.id === person.id)).toMatchObject({
      usedDays: 2,
      availableDays: before - 2,
    });
    const [entry] = await recalculations(id);
    expect(entry).toMatchObject({
      actorId: admin.id,
      before: { days: 3 },
      after: { days: 2, cause: 'holiday' },
    });
  });

  it('BUG-H1 asks before deleting a holiday that changes approved leave, and changes nothing until confirmed', async () => {
    const holiday = await addHoliday(TUESDAY);
    const { id } = await approved();
    const before = await available();
    const refused = await removeHoliday(holiday).expect(409);
    expect(refused.body as ApiError).toMatchObject({ code: 'HOLIDAY_CHANGES_LEAVE', people: 1 });
    expect(await available()).toBe(before);
    expect((await detail(id)).days).toBe(2);
    expect(await recalculations(id)).toHaveLength(0);
    await removeHoliday(holiday, '?confirm=true').expect(204);
    expect(await available()).toBe(before - 1);
    expect((await detail(id)).days).toBe(3);
  });

  it('BUG-H1 asks before moving a holiday, but not before renaming it or touching a pending request', async () => {
    const holiday = await addHoliday(TUESDAY);
    const pending = await request();
    expect(pending.days).toBe(2);
    await moveHoliday(holiday, '2027-01-05').expect(200);
    expect((await detail(pending.id)).days).toBe(3);
    await moveHoliday(holiday, TUESDAY).expect(200);
    await testApp.http
      .post(`/api/leave/approvals/${pending.id}/approve`)
      .set(as(admin))
      .send({})
      .expect(200);
    await moveHoliday(holiday, TUESDAY).expect(200);
    const refused = await moveHoliday(holiday, '2027-01-05').expect(409);
    expect(refused.body).toMatchObject({ people: 1 });
    await moveHoliday(holiday, '2027-01-05', '?confirm=true').expect(200);
    expect((await detail(pending.id)).days).toBe(3);
  });

  it('BUG-H1 counts past leave again and lets the balance go below zero instead of hiding it', async () => {
    const holiday = await addHoliday(TUESDAY);
    await approved();
    const left = await available();
    await adjust(-left).expect(201);
    expect(await available()).toBe(0);
    now.mockReturnValue(AFTER_THE_LEAVE);
    await removeHoliday(holiday, '?confirm=true').expect(204);
    const mine = await balances();
    expect(mine.account).toMatchObject({ available: -1, overdrawn: 1 });
    expect(mine.account.years.at(-1)?.leftDays).toBe(-1);
    const home = await read<LeaveOverview>(person, '/leave/overview');
    expect(home.balances.find(({ type }) => type === 'annual')?.remainingDays).toBe(-1);
  });

  it('BUG-H1 leaves another company and leave outside the date alone', async () => {
    const other = await approved({ from: '2026-12-27', to: '2026-12-28' });
    const before = await available();
    await addHoliday(TUESDAY);
    const foreign = await signUpCompany(testApp, { companyName: 'Elsewhere' });
    await testApp.http
      .post('/api/holidays')
      .set(as(adminOf(foreign)))
      .send({ from: '2026-12-27', nameAr: 'عطلة', nameEn: '' })
      .expect(201);
    expect(await available()).toBe(before);
    expect(await recalculations(other.id)).toHaveLength(0);
  });

  it('BUG-H1 counts leave that has not started again when the weekly days change', async () => {
    const future = await approved();
    const started = await approved({ from: '2026-12-14', to: '2026-12-15' });
    const before = await available();
    const { workplace } = await read<CompanySettings>(admin, '/company/settings');
    // Tuesday becomes a day off.
    await testApp.http
      .put('/api/company/settings')
      .set(as(admin))
      .send({ workplace: { ...workplace, workingWeekdays: [0, 1, 3, 4] } })
      .expect(200);
    expect((await detail(future.id)).days).toBe(2);
    expect((await detail(started.id)).days).toBe(2);
    expect(await available()).toBe(before + 1);
    const [entry] = await recalculations(future.id);
    expect(entry?.after).toMatchObject({ cause: 'working_days' });
  });
});

describe('BUG-K1 adjustments', () => {
  it('BUG-K1 refuses one that makes the available balance negative, saving nothing', async () => {
    const before = await available();
    const refused = await adjust(-(before + 1)).expect(422);
    expect(refused.body).toMatchObject({ code: 'ADJUSTMENT_BELOW_ZERO' });
    expect(await available()).toBe(before);
    const account = await read<LeaveAccountView>(admin, `/employees/${person.id}/leave-account`);
    expect(account.adjustments).toEqual([]);
    await adjust(-before).expect(201);
    expect(await available()).toBe(0);
    await adjust(-1).expect(422);
    await adjust(2).expect(201);
    expect(await available()).toBe(2);
  });
});

describe('BUG-E4 a first year', () => {
  const hiredOn = (date: string) =>
    testApp.prisma.user.update({
      where: { id: person.id },
      data: { joinedOn: new Date(`${date}T00:00:00Z`) },
    });

  it('BUG-E4 comes with the numbers it was worked out from', async () => {
    await hiredOn('2026-03-18');
    const proration = { tierDays: 15, months: 9, hardshipDays: 0 };
    const [year] = (await balances()).account.years.slice(-1);
    expect(year).toMatchObject({ entitlementDays: 12, proration });
    const account = await read<LeaveAccountView>(admin, `/employees/${person.id}/leave-account`);
    expect(account.years.at(-1)).toMatchObject({ entitlementDays: 12, proration });
    const report = await read<LeaveBalanceReport>(admin, '/reports/leave-balances');
    expect(report.rows.find((row) => row.employee.id === person.id)?.proration).toEqual(proration);
  });

  it('says when annual leave starts while it cannot be taken yet', async () => {
    await hiredOn('2026-10-01');
    expect(await read<LeaveOverview>(person, '/leave/overview')).toMatchObject({
      annualStartsOn: '2027-04-01',
    });
    const account = await read<LeaveAccountView>(admin, `/employees/${person.id}/leave-account`);
    expect(account.annualStartsOn).toBe('2027-04-01');
    await hiredOn('2024-10-01');
    expect(await read<LeaveOverview>(person, '/leave/overview')).toMatchObject({
      annualStartsOn: null,
    });
  });
});

it('shows approvers what each request does to the balance', async () => {
  const before = await available();
  const annual = await request();
  const casual = await request({ type: 'casual', from: '2026-12-27', to: '2026-12-27' });
  const unpaid = await request({ type: 'unpaid', from: '2026-12-28', to: '2026-12-28' });
  const { items } = await read<PendingApprovals>(admin, '/leave/approvals');
  const impactOf = (id: string) => items.find((item) => item.id === id)?.balanceImpact;
  expect(impactOf(annual.id)).toEqual([{ year: 2026, before, after: before - 3, casual: null }]);
  expect(impactOf(casual.id)).toMatchObject([
    { before, after: before - 1, casual: { usedBefore: 0, usedAfter: 1 } },
  ]);
  expect(impactOf(unpaid.id)).toEqual([]);
  expect(impactOf(annual.id)).toEqual((await detail(annual.id)).balanceImpact);
});
