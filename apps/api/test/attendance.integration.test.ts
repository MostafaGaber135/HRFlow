// Attendance API on a real database with a pinned server clock: the geofence is checked on the server, the
// time is the server's (never the client's), late arrivals, one check-in/out per day, team scope and tenancy.
import type {
  LeaveOverview,
  MonthAttendance,
  SessionUser,
  TeamAttendance,
  TodayAttendance,
} from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Clock } from '../src/common/clock.js';
import {
  backdateCompany,
  createTestApp,
  signInAs,
  signUpCompany,
  uniqueClientIp,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

const OFFICE = { latitude: 30.0074, longitude: 31.4913 };
/** 0.0004° of latitude is about 44 m: inside the 150 m zone. */
const AT_DESK = { latitude: 30.0078, longitude: 31.4913, accuracyMeters: 12 };
const ACROSS_TOWN = { latitude: 30.0444, longitude: 31.2357, accuracyMeters: 12 };
const MONDAY_0852 = new Date('2026-12-14T06:52:10Z');
const MONDAY_0934 = new Date('2026-12-14T07:34:00Z');
const MONDAY_1705 = new Date('2026-12-14T15:05:00Z');

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;
let clock: Clock;
let manager: { token: string; id: string };
let ahmed: { token: string; id: string };
let mahmoud: { token: string; id: string };
let outsider: { token: string; id: string };
let otherCompany: { token: string; id: string };

const bearer = (token: string) => `Bearer ${token}`;

async function person(company: SignedInCompany, roleKey: 'employee' | 'manager') {
  const token = await signInAs(testApp, company, roleKey);
  const me = await testApp.http.get('/api/auth/me').set('Authorization', bearer(token)).expect(200);
  return { token, id: (me.body as SessionUser).id };
}

const at = (instant: Date) => vi.spyOn(clock, 'now').mockReturnValue(instant);

function checkIn(token: string, body: object) {
  return testApp.http
    .post('/api/attendance/check-in')
    .set('Authorization', bearer(token))
    .set('X-Forwarded-For', '203.0.113.7')
    .send(body);
}

const checkOut = (token: string) =>
  testApp.http.post('/api/attendance/check-out').set('Authorization', bearer(token)).send();

const team = (token: string, query = '') =>
  testApp.http.get(`/api/attendance/team${query}`).set('Authorization', bearer(token));

beforeAll(async () => {
  testApp = await createTestApp();
  clock = testApp.app.get(Clock);
  companyA = await signUpCompany(testApp, { companyName: 'Attendance A' });
  companyB = await signUpCompany(testApp, { companyName: 'Attendance B' });
  manager = await person(companyA, 'manager');
  ahmed = await person(companyA, 'employee');
  mahmoud = await person(companyA, 'employee');
  outsider = await person(companyA, 'employee');
  otherCompany = await person(companyB, 'employee');
  await backdateCompany(testApp, companyA);
  await testApp.prisma.user.updateMany({
    where: { id: { in: [ahmed.id, mahmoud.id] } },
    data: { managerId: manager.id },
  });
  await testApp.prisma.company.update({
    where: { id: companyA.session.user.company.id },
    data: { officeLatitude: OFFICE.latitude, officeLongitude: OFFICE.longitude },
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  await testApp.close();
});

describe('who may use attendance', () => {
  it('lets an employee read their day but not the team table', async () => {
    at(MONDAY_0852);
    const today = await testApp.http
      .get('/api/attendance/today')
      .set('Authorization', bearer(ahmed.token))
      .expect(200);
    expect(today.body).toMatchObject({
      date: '2026-12-14',
      serverTime: MONDAY_0852.toISOString(),
      workStart: '09:00',
      dailyTargetMinutes: 480,
      office: { ...OFFICE, radiusMeters: 150 },
      record: null,
    });
    await team(ahmed.token).expect(403);
  });

  it('does not limit check-in by location before the office is placed', async () => {
    at(MONDAY_0852);
    const response = await checkIn(otherCompany.token, ACROSS_TOWN).expect(200);
    expect((response.body as TodayAttendance).office).toBeNull();
  });
});

describe('check-in', () => {
  it('BUG-G1 with the restriction off, needs no location and stores none', async () => {
    at(MONDAY_0852);
    const id = companyB.session.user.company.id;
    const office = { officeLatitude: OFFICE.latitude, officeLongitude: OFFICE.longitude };
    await testApp.prisma.company.update({ where: { id }, data: office });
    const [first, second] = [
      await person(companyB, 'employee'),
      await person(companyB, 'employee'),
    ];
    const refused = await checkIn(first.token, {}).expect(422);
    expect(refused.body).toMatchObject({ code: 'LOCATION_INACCURATE' });
    await checkIn(first.token, ACROSS_TOWN).expect(422);
    await testApp.prisma.company.update({ where: { id }, data: { officeRestricted: false } });
    await checkIn(first.token, {}).expect(200);
    await checkIn(second.token, ACROSS_TOWN).expect(200);
    const rows = await testApp.prisma.attendance.findMany({
      where: { userId: { in: [first.id, second.id] } },
      select: { checkInLatitude: true, checkInLongitude: true, checkInDistanceMeters: true },
    });
    const nothing = { checkInLatitude: null, checkInLongitude: null, checkInDistanceMeters: null };
    expect(rows).toEqual([nothing, nothing]);
  });

  it('rejects a bad body, an imprecise fix and a point outside the zone', async () => {
    at(MONDAY_0852);
    await checkIn(ahmed.token, { ...AT_DESK, latitude: 200 }).expect(400);
    const imprecise = await checkIn(ahmed.token, { ...AT_DESK, accuracyMeters: 500 }).expect(422);
    expect(imprecise.body).toMatchObject({ code: 'LOCATION_INACCURATE' });
    const outside = await checkIn(ahmed.token, ACROSS_TOWN).expect(422);
    expect(outside.body).toMatchObject({ code: 'OUTSIDE_OFFICE_ZONE' });
  });

  it('stores the server time (ignoring any time the client sends), once a day, audited', async () => {
    at(MONDAY_0852);
    const response = await checkIn(ahmed.token, {
      ...AT_DESK,
      checkInAt: '2026-12-14T05:00:00Z',
    }).expect(200);
    expect((response.body as TodayAttendance).record).toEqual({
      status: 'present',
      checkInAt: MONDAY_0852.toISOString(),
      checkOutAt: null,
      minutesLate: 0,
      workedOnDayOff: false,
      leftEarly: false,
    });
    const again = await checkIn(ahmed.token, AT_DESK).expect(409);
    expect(again.body).toMatchObject({ code: 'ALREADY_CHECKED_IN' });

    const audit = await testApp.prisma.auditLog.findFirstOrThrow({
      where: { actorId: ahmed.id, action: 'attendance.checked_in' },
    });
    expect(audit.after).toMatchObject({
      distanceMeters: 44,
      accuracyMeters: 12,
      ip: '203.0.113.7',
    });
    const notice = await testApp.prisma.notification.findFirstOrThrow({
      where: { recipientId: manager.id, messageKey: 'attendance.checkedIn' },
    });
    expect(notice).toMatchObject({ tone: 'info', params: { actorId: ahmed.id, time: '08:52' } });
  });

  it('marks an arrival after the grace period late', async () => {
    at(MONDAY_0934);
    const response = await checkIn(mahmoud.token, AT_DESK).expect(200);
    expect((response.body as TodayAttendance).record).toMatchObject({
      status: 'late',
      minutesLate: 34,
    });
  });
});

describe('check-out', () => {
  it('needs a check-in first and happens once', async () => {
    at(MONDAY_1705);
    const notYet = await checkOut(outsider.token).expect(409);
    expect(notYet.body).toMatchObject({ code: 'NOT_CHECKED_IN' });
    const done = await checkOut(ahmed.token).expect(200);
    expect((done.body as TodayAttendance).record?.checkOutAt).toBe(MONDAY_1705.toISOString());
    const again = await checkOut(ahmed.token).expect(409);
    expect(again.body).toMatchObject({ code: 'ALREADY_CHECKED_OUT' });
  });
});

describe('team attendance', () => {
  it('BUG-D2 shows a manager their direct reports only, with worked hours', async () => {
    at(MONDAY_1705);
    const response = await team(manager.token).expect(200);
    const body = response.body as TeamAttendance;
    expect(body.scope).toBe('team');
    const byId = new Map(body.items.map((row) => [row.employee.id, row]));
    expect([...byId.keys()].sort()).toEqual([ahmed.id, mahmoud.id].sort());
    expect(byId.get(ahmed.id)).toMatchObject({ status: 'present', workedMinutes: 492 });
    expect(byId.get(mahmoud.id)).toMatchObject({ status: 'late', workedMinutes: null });
  });

  it('filters by status and name, and reads a past day as absent', async () => {
    at(MONDAY_1705);
    const late = await team(manager.token, '?status=late').expect(200);
    expect((late.body as TeamAttendance).items.map((row) => row.employee.id)).toEqual([mahmoud.id]);
    const past = await team(manager.token, '?date=2026-12-13').expect(200);
    expect((past.body as TeamAttendance).items.every((row) => row.status === 'absent')).toBe(true);
    await team(manager.token, '?status=unknown').expect(400);
  });

  it('shows the whole company only with att.edit, and never another company', async () => {
    at(MONDAY_1705);
    const admin = companyA.session.accessToken;
    const response = await team(admin).expect(200);
    const body = response.body as TeamAttendance;
    expect(body.scope).toBe('company');
    const ids = body.items.map((row) => row.employee.id);
    expect(ids).toEqual(expect.arrayContaining([outsider.id, ahmed.id]));
    expect(ids).not.toContain(otherCompany.id);
  });
});

describe('monthly calendar', () => {
  it('resolves weekends, absences, today and the future', async () => {
    at(MONDAY_1705);
    const response = await testApp.http
      .get('/api/attendance/month?month=2026-12')
      .set('Authorization', bearer(ahmed.token))
      .set('X-Forwarded-For', uniqueClientIp())
      .expect(200);
    const days = new Map(
      (response.body as MonthAttendance).days.map((day) => [day.date, day.status]),
    );
    expect(days.size).toBe(31);
    expect(days.get('2026-12-11')).toBe('weekend');
    expect(days.get('2026-12-13')).toBe('absent');
    expect(days.get('2026-12-14')).toBe('present');
    expect(days.get('2026-12-15')).toBe('none');
    await testApp.http
      .get('/api/attendance/month?month=2026-13')
      .set('Authorization', bearer(ahmed.token))
      .expect(400);
  });
});

describe('home leave overview', () => {
  it("shows this year's balances and only your own requests", async () => {
    at(MONDAY_1705);
    const companyId = companyA.session.user.company.id;
    const annual = await testApp.prisma.leaveType.findFirstOrThrow({
      where: { companyId, key: 'annual' },
    });
    await testApp.prisma.leaveBalance.create({
      data: {
        companyId,
        userId: ahmed.id,
        leaveTypeId: annual.id,
        year: 2026,
        allowanceDays: 21,
        usedDays: 7,
      },
    });
    await testApp.prisma.leaveRequest.create({
      data: {
        companyId,
        code: 'R-9001',
        userId: mahmoud.id,
        leaveTypeId: annual.id,
        startDate: new Date('2026-12-20T00:00:00Z'),
        endDate: new Date('2026-12-20T00:00:00Z'),
        workingDays: 1,
        reason: 'Not Ahmed',
        status: 'pending',
      },
    });
    const response = await testApp.http
      .get('/api/leave/overview')
      .set('Authorization', bearer(ahmed.token))
      .expect(200);
    const body = response.body as LeaveOverview;
    expect(body.year).toBe(2026);
    expect(body.balances[0]).toEqual({
      type: 'annual',
      totalDays: 21,
      usedDays: 7,
      remainingDays: 14,
    });
    // A row from before Law 14 keeps its 21 days as a floor, above the first year's 15 (acquired rights).
    expect(body.balances.map((balance) => balance.type)).toEqual(['annual', 'casual', 'sick']);
    expect(body.toSettle).toBe(0);
    expect(body.recent).toEqual([]);
  });
});
