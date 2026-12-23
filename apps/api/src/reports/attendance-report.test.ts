// Report arithmetic on a three-person company over two working days.
import { describe, expect, it } from 'vitest';
import { buildAttendanceReport, type ReportFacts, type ReportRecord } from './attendance-report.js';

const SUNDAY = '2026-12-06';
const MONDAY = '2026-12-07';
const MILLISECONDS_PER_HOUR = 3_600_000;

function record(
  userId: string,
  date: string,
  status: ReportRecord['status'],
  hours?: number,
  workedOnDayOff = false,
): ReportRecord {
  const checkInAt = new Date(`${date}T07:00:00Z`);
  return {
    userId,
    date,
    status,
    workedOnDayOff,
    checkInAt: hours ? checkInAt : null,
    checkOutAt: hours ? new Date(checkInAt.getTime() + hours * MILLISECONDS_PER_HOUR) : null,
  };
}
const person = (id: string, departmentId: string | null, trackedFrom = '2026-01-01') => ({
  id,
  departmentId,
  trackedFrom,
});
const facts = (change: Partial<ReportFacts> = {}): ReportFacts => ({
  workingDays: [SUNDAY, MONDAY],
  people: [person('a', 'it'), person('b', 'it'), person('c', null)],
  records: [],
  leaves: new Map(),
  ...change,
});

describe('buildAttendanceReport', () => {
  it('splits scheduled days into attended, absent and leave', () => {
    const report = buildAttendanceReport(
      facts({
        records: [
          record('a', SUNDAY, 'present', 8),
          record('a', MONDAY, 'late', 7),
          record('c', MONDAY, 'late'),
        ],
        leaves: new Map([['b', [{ from: SUNDAY, to: SUNDAY }]]]),
      }),
    );
    expect(report).toMatchObject({
      attendanceRate: 50,
      absenceRate: 33.3,
      lateArrivals: 2,
      averageDailyHours: 7.5,
      trend: [
        { date: SUNDAY, rate: 33.3 },
        { date: MONDAY, rate: 66.7 },
      ],
    });
    expect([...report.lateByDepartment]).toEqual([
      ['it', 1],
      [null, 1],
    ]);
    expect([...report.summaryByDepartment]).toEqual([
      ['it', { people: 2, attendanceRate: 50, lateArrivals: 1, leaveDays: 1 }],
      [null, { people: 1, attendanceRate: 50, lateArrivals: 1, leaveDays: 0 }],
    ]);
  });

  it('BUG-D1 does not schedule people before tracking started, or count days outside the calendar', () => {
    const report = buildAttendanceReport(
      facts({
        people: [person('a', 'it'), person('new', 'it', MONDAY)],
        records: [
          record('a', SUNDAY, 'present'),
          record('a', MONDAY, 'present'),
          record('new', MONDAY, 'present'),
          record('a', '2026-12-05', 'late'),
        ],
      }),
    );
    expect(report).toMatchObject({ attendanceRate: 100, absenceRate: 0, lateArrivals: 0 });
  });

  it('BUG-D1 leaves days before tracking started out of every figure', () => {
    const report = buildAttendanceReport(
      facts({
        people: [person('new', 'it', MONDAY)],
        records: [record('new', SUNDAY, 'late', 2), record('new', MONDAY, 'present', 8)],
      }),
    );
    expect(report).toMatchObject({ attendanceRate: 100, lateArrivals: 0, averageDailyHours: 8 });
    expect(report.trend).toEqual([{ date: MONDAY, rate: 100 }]);
  });

  it('BUG-D3 counts work on days off apart from the rates', () => {
    const report = buildAttendanceReport(
      facts({
        people: [person('a', 'it')],
        records: [record('a', '2026-12-05', 'present', 4, true)],
      }),
    );
    expect(report).toMatchObject({ daysOffWorked: 1, attendanceRate: 0, averageDailyHours: null });
  });

  it('has no rates when nobody was scheduled', () => {
    expect(buildAttendanceReport(facts({ workingDays: [] }))).toMatchObject({
      attendanceRate: null,
      absenceRate: null,
      averageDailyHours: null,
      trend: [],
    });
  });
});
