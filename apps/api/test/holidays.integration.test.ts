// Phase 10B on a real database, clock pinned to Mon 14 Dec 2026: the company holiday calendar (co.set to manage,
// everyone to read, own company only, audited), holidays in leave day counts and attendance (never absent or late,
// "worked on a holiday" kept, nobody "on leave" on a holiday), the six-months rule (Art. 124), My balances, what a
// decision does to the balance, casual leave end to end, and the leave balances report and its scope.
import type {
  AttendanceSummary,
  Holiday,
  HolidayBatchResult,
  HolidayList,
  LeaveBalanceReport,
  LeaveFormOptions,
  LeaveOverview,
  LeaveRequestDetail,
  MyLeaveBalances,
  TodayAttendance,
} from '@hrflow/shared';
import { DEFAULT_LEAVE_POLICY } from '@hrflow/shared';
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
/** Tue 22 Dec 2026, 11:30 in Cairo: well past the start of work. */
const HOLIDAY_LATE_MORNING = new Date('2026-12-22T09:30:00Z');
const AT_DESK = { latitude: 30.0078, longitude: 31.4913, accuracyMeters: 12 };

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;
let now: MockInstance<Clock['now']>;

const as = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const api = {
  list: (who: SignedInPerson, year: number) =>
    testApp.http.get(`/api/holidays?year=${String(year)}`).set(as(who)),
  add: (who: SignedInPerson, body: object) =>
    testApp.http.post('/api/holidays').set(as(who)).send(body),
  edit: (who: SignedInPerson, id: string, body: object) =>
    testApp.http.put(`/api/holidays/${id}`).set(as(who)).send(body),
  remove: (who: SignedInPerson, id: string) =>
    testApp.http.delete(`/api/holidays/${id}`).set(as(who)),
  official: (who: SignedInPerson, year: number) =>
    testApp.http.post('/api/holidays/official').set(as(who)).send({ year }),
  importRows: (who: SignedInPerson, rows: object[]) =>
    testApp.http.post('/api/holidays/import').set(as(who)).send({ rows }),
};
const yearOf = async (who: SignedInPerson, year: number) =>
  ((await api.list(who, year).expect(200)).body as HolidayList).items;
const auditOf = (action: string) =>
  testApp.prisma.auditLog.findMany({
    where: { companyId: companyA.session.user.company.id, action },
  });

/** Each describe gets its own company, so holidays added in one never move days in another. */
async function freshCompany(name: string): Promise<SignedInCompany> {
  return signUpCompany(testApp, { companyName: name });
}

async function employeeOf(company: SignedInCompany, managerId?: string) {
  const person = await addPerson(testApp, company, 'employee');
  if (managerId)
    await testApp.prisma.user.update({ where: { id: person.id }, data: { managerId } });
  return person;
}

function requestLeave(who: SignedInPerson, change: Record<string, string> = {}) {
  const fields = {
    type: 'annual',
    from: '2026-12-20',
    to: '2026-12-22',
    reason: 'Family trip',
    intent: 'submit',
    ...change,
  };
  const request = testApp.http.post('/api/leave/requests').set(as(who));
  for (const [name, value] of Object.entries(fields)) void request.field(name, value);
  return request;
}
const leaveDetail = async (who: SignedInPerson, id: string) =>
  (await testApp.http.get(`/api/leave/requests/${id}`).set(as(who)).expect(200))
    .body as LeaveRequestDetail;
const approve = (who: SignedInPerson, id: string) =>
  testApp.http.post(`/api/leave/approvals/${id}/approve`).set(as(who)).send({}).expect(200);
const myBalances = async (who: SignedInPerson) =>
  (await testApp.http.get('/api/leave/balances').set(as(who)).expect(200)).body as MyLeaveBalances;
const overview = async (who: SignedInPerson) =>
  (await testApp.http.get('/api/leave/overview').set(as(who)).expect(200)).body as LeaveOverview;

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now').mockReturnValue(MONDAY);
  companyA = await freshCompany('Holidays A');
  companyB = await freshCompany('Holidays B');
});
beforeEach(() => {
  now.mockReturnValue(MONDAY);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('the holiday calendar', () => {
  it('adds one day or a few in a row, in both languages, and audits it', async () => {
    const admin = adminOf(companyA);
    const single = await api
      .add(admin, { from: '2027-03-01', nameAr: 'يوم الشركة', nameEn: 'Company day' })
      .expect(201);
    expect(single.body).toEqual([
      expect.objectContaining({
        date: '2027-03-01',
        name: { ar: 'يوم الشركة', en: 'Company day' },
        kind: 'company',
      }),
    ]);
    const eid = await api
      .add(admin, {
        from: '2027-03-20',
        to: '2027-03-22',
        nameAr: 'عيد الفطر',
        nameEn: '',
        kind: 'official',
      })
      .expect(201);
    expect((eid.body as Holiday[]).map((row) => [row.date, row.name.en, row.kind])).toEqual([
      ['2027-03-20', 'عيد الفطر', 'official'],
      ['2027-03-21', 'عيد الفطر', 'official'],
      ['2027-03-22', 'عيد الفطر', 'official'],
    ]);
    expect((await yearOf(admin, 2027)).map((row) => row.date)).toEqual([
      '2027-03-01',
      '2027-03-20',
      '2027-03-21',
      '2027-03-22',
    ]);
    expect(await auditOf('holiday.added')).toHaveLength(2);
  });

  it('refuses a day already in the calendar and a span longer than a week', async () => {
    const admin = adminOf(companyA);
    const clash = await api
      .add(admin, { from: '2027-03-19', to: '2027-03-20', nameAr: 'عطلة', nameEn: '' })
      .expect(409);
    expect(clash.body).toMatchObject({ code: 'HOLIDAY_EXISTS' });
    await api
      .add(admin, { from: '2027-04-01', to: '2027-04-08', nameAr: 'إغلاق', nameEn: '' })
      .expect(400);
    // Nothing of the refused span was added.
    expect((await yearOf(admin, 2027)).some((row) => row.date === '2027-03-19')).toBe(false);
  });

  it('edits and deletes, with the old values in the audit', async () => {
    const admin = adminOf(companyA);
    const [created] = (
      await api.add(admin, { from: '2027-08-01', nameAr: 'قديم', nameEn: 'Old' }).expect(201)
    ).body as Holiday[];
    const id = created?.id ?? '';
    const moved = await api
      .edit(admin, id, { date: '2027-08-02', nameAr: 'جديد', nameEn: 'New', kind: 'company' })
      .expect(200);
    expect(moved.body).toMatchObject({ date: '2027-08-02', name: { ar: 'جديد', en: 'New' } });
    const [update] = await auditOf('holiday.updated');
    expect(update?.before).toMatchObject({ date: '2027-08-01', name: { en: 'Old' } });
    await api
      .edit(admin, id, { date: '2027-03-01', nameAr: 'جديد', nameEn: 'New', kind: 'company' })
      .expect(409);
    await api.remove(admin, id).expect(204);
    expect(await auditOf('holiday.deleted')).toHaveLength(1);
    await api.remove(admin, id).expect(404);
  });

  it("adds Egypt's seven fixed-date official holidays once, and imports rows skipping known days", async () => {
    const admin = adminOf(companyA);
    expect((await api.official(admin, 2028).expect(201)).body).toEqual({ added: 7, skipped: 0 });
    expect((await api.official(admin, 2028).expect(201)).body).toEqual({ added: 0, skipped: 7 });
    const year = await yearOf(admin, 2028);
    expect(year.map((row) => row.date.slice(5))).toEqual([
      '01-07',
      '01-25',
      '04-25',
      '05-01',
      '06-30',
      '07-23',
      '10-06',
    ]);
    expect(year.every((row) => row.kind === 'official')).toBe(true);
    const imported = await api
      .importRows(admin, [
        { date: '2028-01-07', nameAr: 'مكرر', nameEn: '' },
        { date: '2028-04-17', nameAr: 'شم النسيم', nameEn: 'Sham El-Nessim' },
      ])
      .expect(201);
    expect(imported.body as HolidayBatchResult).toEqual({ added: 1, skipped: 1 });
    const row = { date: '2028-05-05', nameAr: 'يوم', nameEn: '' };
    await api.importRows(admin, [row, row]).expect(400);
    expect(await auditOf('holiday.official_added')).toHaveLength(2);
    expect(await auditOf('holiday.imported')).toHaveLength(1);
  });

  it('is read by everyone but managed only with co.set, and never across companies', async () => {
    const employee = await employeeOf(companyA);
    expect((await yearOf(employee, 2027)).length).toBeGreaterThan(0);
    await api.add(employee, { from: '2027-09-01', nameAr: 'يوم', nameEn: '' }).expect(403);
    await api.official(employee, 2029).expect(403);
    const [someone] = await yearOf(adminOf(companyA), 2027);
    const foreign = adminOf(companyB);
    expect(await yearOf(foreign, 2027)).toEqual([]);
    await api
      .edit(foreign, someone?.id ?? '', {
        date: '2027-09-09',
        nameAr: 'x',
        nameEn: '',
        kind: 'company',
      })
      .expect(404);
    await api.remove(foreign, someone?.id ?? '').expect(404);
  });
});

describe('holidays in leave and attendance', () => {
  let company: SignedInCompany;
  beforeAll(async () => {
    company = await freshCompany('Holidays C');
    await api
      .add(adminOf(company), { from: '2026-12-22', nameAr: 'عطلة', nameEn: 'Day off' })
      .expect(201);
  });

  it('leaves the holiday out of the form calendar count and the stored request', async () => {
    const employee = await employeeOf(company, adminOf(company).id);
    const options = (
      await testApp.http.get('/api/leave/requests/form-options').set(as(employee)).expect(200)
    ).body as LeaveFormOptions;
    expect(options.calendar.holidays).toContain('2026-12-22');
    // Sun 20 – Tue 22 Dec: three working days, one of them the holiday.
    const created = (await requestLeave(employee).expect(201)).body as LeaveRequestDetail;
    expect(created.days).toBe(2);
  });

  it('never makes a check-in on a holiday late, and keeps that it was a day off', async () => {
    const employee = await employeeOf(company);
    now.mockReturnValue(HOLIDAY_LATE_MORNING);
    const response = await testApp.http
      .post('/api/attendance/check-in')
      .set(as(employee))
      .send({ ...AT_DESK, confirmDayOff: true })
      .expect(200);
    expect((response.body as TodayAttendance).record).toMatchObject({
      status: 'present',
      minutesLate: 0,
      workedOnDayOff: true,
    });
  });

  it('counts nobody "on leave" on a holiday inside their leave', async () => {
    const admin = adminOf(company);
    const employee = await employeeOf(company, admin.id);
    const request = (
      await requestLeave(employee, { from: '2026-12-21', to: '2026-12-23' }).expect(201)
    ).body as LeaveRequestDetail;
    await approve(admin, request.id);
    now.mockReturnValue(HOLIDAY_LATE_MORNING);
    const summary = (await testApp.http.get('/api/attendance/summary').set(as(admin)).expect(200))
      .body as AttendanceSummary;
    expect(summary.date).toBe('2026-12-22');
    expect(summary.counts.leave).toBe(0);
  });
});

describe('the first six months (Art. 124)', () => {
  let company: SignedInCompany;
  let newcomer: SignedInPerson;
  beforeAll(async () => {
    company = await freshCompany('Holidays D');
    newcomer = await employeeOf(company, adminOf(company).id);
    await testApp.prisma.user.update({
      where: { id: newcomer.id },
      data: { joinedOn: new Date('2026-10-01T00:00:00Z') },
    });
  });

  it('refuses annual and casual leave before six months, with the date they start', async () => {
    for (const type of ['annual', 'casual']) {
      const refused = await requestLeave(newcomer, {
        type,
        from: '2026-12-20',
        to: '2026-12-20',
      }).expect(422);
      expect(refused.body).toMatchObject({ code: 'SERVICE_TOO_SHORT' });
    }
    const mine = await myBalances(newcomer);
    expect(mine).toMatchObject({ annualFrom: '2027-04-01', serviceMonths: 2, tier: 'none' });
    // Sick leave has no waiting time.
    await requestLeave(newcomer, { type: 'sick', from: '2026-12-20', to: '2026-12-20' })
      .attach('attachment', Buffer.from('%PDF-1.7\nreport'), 'report.pdf')
      .expect(201);
  });

  it('follows a company that allows leave sooner, never later', async () => {
    const admin = adminOf(company);
    const policy = {
      ...DEFAULT_LEAVE_POLICY,
      annual: { ...DEFAULT_LEAVE_POLICY.annual, minServiceMonths: 7 },
    };
    const later = await testApp.http
      .put('/api/company/settings')
      .set(as(admin))
      .send({ leavePolicy: policy });
    expect(later.status).toBe(400);
    expect(later.body).toMatchObject({
      fields: { 'leavePolicy.annual.minServiceMonths': 'below_legal_minimum' },
    });
    const sooner = { ...policy, annual: { ...policy.annual, minServiceMonths: 2 } };
    await testApp.http
      .put('/api/company/settings')
      .set(as(admin))
      .send({ leavePolicy: sooner })
      .expect(200);
    expect((await myBalances(newcomer)).annualFrom).toBe('2026-12-01');
    // Three months by the year's end: the first year's 15 days prorated to 4, from 1 December on.
    expect((await myBalances(newcomer)).account.available).toBe(4);
    await requestLeave(newcomer, { from: '2026-12-21', to: '2026-12-21' }).expect(201);
  });
});

describe('balances and decisions', () => {
  let company: SignedInCompany;
  let manager: SignedInPerson;
  beforeAll(async () => {
    company = await freshCompany('Holidays E');
    manager = await addPerson(testApp, company, 'manager');
  });

  it('My balances breaks the annual account down by year, with the casual cap', async () => {
    const employee = await employeeOf(company, manager.id);
    const mine = await myBalances(employee);
    expect(mine).toMatchObject({
      today: '2026-12-14',
      year: 2026,
      joinedOn: '2026-01-01',
      serviceMonths: 11,
      annualFrom: '2026-07-01',
      tier: 'firstYear',
      account: { available: 15, toSettle: 0 },
      casual: { maxDaysPerYear: 7, maxDaysPerRequest: 2, usedDays: 0 },
    });
    expect(mine.account.years.at(-1)).toMatchObject({
      year: 2026,
      entitlementDays: 15,
      leftDays: 15,
    });
    expect(mine.balances.map((row) => row.type)).toContain('maternity');
    expect(mine).not.toHaveProperty('account.adjustments');
  });

  it('shows the person and the approver what approving does, and casual leave end to end', async () => {
    const employee = await employeeOf(company, manager.id);
    const request = (
      await requestLeave(employee, { type: 'casual', from: '2026-12-20', to: '2026-12-21' }).expect(
        201,
      )
    ).body as LeaveRequestDetail;
    const casual = { usedBefore: 0, usedAfter: 2, maxDaysPerYear: 7 };
    const expected = [{ year: 2026, before: 15, after: 13, casual }];
    expect((await leaveDetail(employee, request.id)).balanceImpact).toEqual(expected);
    expect((await leaveDetail(manager, request.id)).balanceImpact).toEqual(expected);
    await approve(manager, request.id);
    expect((await leaveDetail(manager, request.id)).balanceImpact).toEqual([]);
    const balances = (await overview(employee)).balances;
    expect(balances.find((row) => row.type === 'annual')).toMatchObject({ remainingDays: 13 });
    expect(balances.find((row) => row.type === 'casual')).toMatchObject({
      usedDays: 2,
      remainingDays: 5,
    });
    expect((await myBalances(employee)).casual.usedDays).toBe(2);
  });

  it('has no balance impact for types that are not taken from annual leave', async () => {
    const employee = await employeeOf(company, manager.id);
    const request = (
      await requestLeave(employee, { type: 'unpaid', from: '2026-12-20', to: '2026-12-20' }).expect(
        201,
      )
    ).body as LeaveRequestDetail;
    expect(request.balanceImpact).toEqual([]);
  });
});

describe('the leave balances report', () => {
  let company: SignedInCompany;
  let manager: SignedInPerson;
  let report: string;
  let outsider: SignedInPerson;
  beforeAll(async () => {
    company = await freshCompany('Holidays F');
    manager = await addPerson(testApp, company, 'manager');
    report = (await employeeOf(company, manager.id)).id;
    outsider = await employeeOf(company);
  });
  const read = (who: SignedInPerson, query = '') =>
    testApp.http.get(`/api/reports/leave-balances${query}`).set(as(who));

  it('shows the whole company to the admin, and each row from the leave engine', async () => {
    const body = (await read(adminOf(company)).expect(200)).body as LeaveBalanceReport;
    expect(body.year).toBe(2026);
    expect(body.settleWithinYears).toBe(3);
    const ids = body.rows.map((row) => row.employee.id);
    expect(ids).toEqual(expect.arrayContaining([report, outsider.id, manager.id]));
    expect(body.rows.find((row) => row.employee.id === report)).toMatchObject({
      joinedOn: '2026-01-01',
      entitlementDays: 15,
      usedDays: 0,
      availableDays: 15,
      toSettleDays: 0,
    });
    expect(body.totals.people).toBe(body.rows.length);
  });

  it('shows a manager only the people who report to them, and nobody to an employee', async () => {
    const body = (await read(manager).expect(200)).body as LeaveBalanceReport;
    expect(body.rows.map((row) => row.employee.id)).toEqual([report]);
    await read(outsider).expect(403);
  });

  it('filters to balances waiting to be settled', async () => {
    const body = (await read(adminOf(company), '?toSettleOnly=true').expect(200))
      .body as LeaveBalanceReport;
    expect(body.rows).toEqual([]);
    expect(body.totals).toMatchObject({ people: 0, toSettlePeople: 0 });
  });

  it('exports an Excel file and audits the export', async () => {
    const response = await read(adminOf(company), '/export?locale=ar').expect(200);
    expect(response.headers['content-type']).toContain('spreadsheetml');
    expect(response.headers['content-disposition']).toContain('leave-balances-2026.xlsx');
    const audits = await testApp.prisma.auditLog.findMany({
      where: { companyId: company.session.user.company.id, entityId: 'leave-balances:2026' },
    });
    expect(audits).toHaveLength(1);
    await read(manager, '/export?locale=en').expect(200);
  });
});
