// The attendance rules of docs/ATTENDANCE.md on a real database with a pinned clock: tracking starts when somebody was
// added (BUG-D1), a day off can be worked after a confirmation and is never late (BUG-D3), no office means no zone
// (BUG-D5), the target follows the shift (BUG-D6), and leaving early asks first and is kept.
import type {
  ApiError,
  AttendanceReport,
  AttendanceSummary,
  Holiday,
  MonthAttendance,
  TeamAttendance,
  TodayAttendance,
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
  backdateCompany,
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const MONDAY = '2026-12-14';
const FRIDAY = '2026-12-11';
const FRIDAY_1100 = new Date('2026-12-11T09:00:00Z');
const FRIDAY_1300 = new Date('2026-12-11T11:00:00Z');
const MONDAY_0934 = new Date('2026-12-14T07:34:00Z');
const MONDAY_1500 = new Date('2026-12-14T13:00:00Z');
const MONDAY_1800 = new Date('2026-12-14T16:00:00Z');
const PLACE = { latitude: 30.0078, longitude: 31.4913, accuracyMeters: 12 };

let testApp: TestApp;
let now: MockInstance<Clock['now']>;
let company: SignedInCompany;
let admin: SignedInPerson;
let person: SignedInPerson;

const as = (who: SignedInPerson) => ({ Authorization: `Bearer ${who.token}` });
const read = async <T>(who: SignedInPerson, path: string) =>
  (await testApp.http.get(`/api${path}`).set(as(who)).expect(200)).body as T;
const checkIn = (body: object = {}) =>
  testApp.http
    .post('/api/attendance/check-in')
    .set(as(person))
    .send({ ...PLACE, ...body });
const checkOut = (body?: object) =>
  testApp.http.post('/api/attendance/check-out').set(as(person)).send(body);
const rowOf = async (date: string, who = person) =>
  (await read<TeamAttendance>(admin, `/attendance/team?date=${date}`)).items.find(
    (row) => row.employee.id === who.id,
  );
const filtered = async (date: string, status: string) =>
  (await read<TeamAttendance>(admin, `/attendance/team?date=${date}&status=${status}`)).items.map(
    (row) => row.employee.id,
  );

beforeAll(async () => {
  testApp = await createTestApp();
  now = vi.spyOn(testApp.app.get(Clock), 'now');
});
beforeEach(async () => {
  now.mockReturnValue(MONDAY_0934);
  company = await signUpCompany(testApp, { companyName: 'Attendance rules' });
  admin = adminOf(company);
  person = await addPerson(testApp, company, 'employee');
});
afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('BUG-D1 tracking starts when a person was added', () => {
  const addedOn = (id: string, at: string) =>
    testApp.prisma.user.update({ where: { id }, data: { createdAt: new Date(at) } });

  it('BUG-D1 shows earlier days as untracked and leaves them out of the rates, the owner too', async () => {
    await backdateCompany(testApp, company);
    await addedOn(admin.id, '2026-12-13T08:00:00Z');
    await addedOn(person.id, '2026-12-13T08:00:00Z');
    await testApp.prisma.user.update({
      where: { id: admin.id },
      data: { joinedOn: new Date('2020-01-01T00:00:00Z') },
    });
    for (const who of [admin, person]) {
      expect((await rowOf('2026-12-10', who))?.status).toBe('untracked');
      expect((await rowOf('2026-12-13', who))?.status).toBe('absent');
      const { days } = await read<MonthAttendance>(who, '/attendance/month?month=2026-12');
      const statuses = new Map(days.map((day) => [day.date, day.status]));
      expect(statuses.get('2026-12-10')).toBe('untracked');
      expect(statuses.get(FRIDAY)).toBe('untracked');
      expect(statuses.get('2026-12-13')).toBe('absent');
    }
    const report = await read<AttendanceReport>(admin, '/reports/attendance?range=30');
    expect(report.trend).toEqual([{ date: '2026-12-13', rate: 0 }]);
    expect(await filtered('2026-12-10', 'absent')).toEqual([]);
  });

  it('BUG-D1 has no rate at all for a company created today', async () => {
    await testApp.prisma.company.update({
      where: { id: company.session.user.company.id },
      data: { createdAt: MONDAY_0934 },
    });
    const report = await read<AttendanceReport>(admin, '/reports/attendance?range=90');
    expect(report).toMatchObject({ attendanceRate: null, absenceRate: null, trend: [] });
  });

  it('counts only people who already started in the head counts', async () => {
    await backdateCompany(testApp, company);
    await testApp.prisma.user.updateMany({
      where: { id: { in: [admin.id, person.id] } },
      data: { joinedOn: new Date('2026-01-01T00:00:00Z') },
    });
    await testApp.prisma.user.update({
      where: { id: person.id },
      data: { joinedOn: new Date('2027-02-01T00:00:00Z') },
    });
    const summary = await read<AttendanceSummary>(admin, '/attendance/summary');
    expect(summary.total).toBe(1);
  });
});

describe('BUG-D3 working on a day off', () => {
  it('BUG-D3 asks first, then flags the day and never calls it late', async () => {
    now.mockReturnValue(FRIDAY_1100);
    expect((await read<TodayAttendance>(person, '/attendance/today')).dayOff).toBe('weekend');
    const refused = await checkIn().expect(409);
    expect((refused.body as ApiError).code).toBe('DAY_OFF_CONFIRMATION');
    expect(await testApp.prisma.attendance.count({ where: { userId: person.id } })).toBe(0);
    const done = await checkIn({ confirmDayOff: true }).expect(200);
    expect((done.body as TodayAttendance).record).toMatchObject({
      status: 'present',
      minutesLate: 0,
      workedOnDayOff: true,
    });
    // Nobody leaves early on a day off.
    now.mockReturnValue(FRIDAY_1300);
    expect(((await checkOut().expect(200)).body as TodayAttendance).record?.leftEarly).toBe(false);
  });

  it('BUG-D3 BUG-D7 shows it in the team table, its filter, the calendar and the report', async () => {
    now.mockReturnValue(FRIDAY_1100);
    await checkIn({ confirmDayOff: true }).expect(200);
    expect(await rowOf(FRIDAY)).toMatchObject({ status: 'present', workedOnDayOff: true });
    await backdateCompany(testApp, company);
    await testApp.prisma.user.update({
      where: { id: admin.id },
      data: { joinedOn: new Date('2026-01-01T00:00:00Z') },
    });
    expect(await filtered(FRIDAY, 'workedOnDayOff')).toEqual([person.id]);
    expect(await filtered(FRIDAY, 'weekend')).toEqual([admin.id]);
    const { days } = await read<MonthAttendance>(person, '/attendance/month?month=2026-12');
    expect(days.find((day) => day.date === FRIDAY)?.workedOnDayOff).toBe(true);
    now.mockReturnValue(MONDAY_0934);
    const report = await read<AttendanceReport>(admin, '/reports/attendance?range=7');
    expect(report).toMatchObject({ daysOffWorked: 1, lateArrivals: 0 });
  });

  it('BUG-D3 flags a late arrival again when its day becomes a holiday, and back, audited', async () => {
    await checkIn().expect(200);
    const stored = () =>
      testApp.prisma.attendance.findFirstOrThrow({ where: { userId: person.id } });
    expect(await stored()).toMatchObject({ status: 'late', minutesLate: 34 });
    const added = await testApp.http
      .post('/api/holidays')
      .set(as(admin))
      .send({ from: MONDAY, nameAr: 'عطلة', nameEn: 'Day off' })
      .expect(201);
    expect(await stored()).toMatchObject({
      status: 'present',
      minutesLate: 0,
      workedOnDayOff: true,
    });
    const [holiday] = added.body as Holiday[];
    await testApp.http
      .delete(`/api/holidays/${holiday?.id ?? ''}`)
      .set(as(admin))
      .expect((response) => {
        expect(response.status).toBeLessThan(300);
      });
    expect(await stored()).toMatchObject({
      status: 'late',
      minutesLate: 34,
      workedOnDayOff: false,
    });
    const entries = await testApp.prisma.auditLog.findMany({
      where: { action: 'attendance.reflagged', entityId: `${person.id}:${MONDAY}` },
    });
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ actorId: admin.id });
  });
});

describe('the working day from Company settings', () => {
  it('BUG-D5 BUG-D6 has no office zone before the office is placed, and a target as long as the shift', async () => {
    await testApp.prisma.company.update({
      where: { id: company.session.user.company.id },
      data: { workStart: '08:30', workEnd: '16:00' },
    });
    expect(await read<TodayAttendance>(person, '/attendance/today')).toMatchObject({
      office: null,
      dailyTargetMinutes: 450,
      dayOff: null,
    });
  });

  it('asks before an early check-out and keeps that it was early', async () => {
    now.mockReturnValue(MONDAY_1500);
    expect(((await checkOut().expect(409)).body as ApiError).code).toBe('NOT_CHECKED_IN');
    now.mockReturnValue(MONDAY_0934);
    await checkIn().expect(200);
    now.mockReturnValue(MONDAY_1500);
    const refused = await checkOut({}).expect(409);
    expect((refused.body as ApiError).code).toBe('EARLY_CHECKOUT_CONFIRMATION');
    expect((await rowOf(MONDAY))?.checkOutAt).toBeNull();
    const done = await checkOut({ confirmEarly: true }).expect(200);
    expect((done.body as TodayAttendance).record?.leftEarly).toBe(true);
    expect(await rowOf(MONDAY)).toMatchObject({ status: 'late', leftEarly: true });
  });

  it('does not call a check-out after the end of the day early', async () => {
    await checkIn().expect(200);
    now.mockReturnValue(MONDAY_1800);
    const done = await checkOut().expect(200);
    expect((done.body as TodayAttendance).record?.leftEarly).toBe(false);
  });
});
