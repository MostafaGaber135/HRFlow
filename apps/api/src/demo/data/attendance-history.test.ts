import { DEFAULT_WORKING_WEEKDAYS } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { generateHistory, prototypeHash } from './attendance-history.js';
import { AHMED_CALENDAR_OVERRIDES } from './sample-data.js';

const calendar = { workingWeekdays: DEFAULT_WORKING_WEEKDAYS, holidays: [] };
const policy = { workStart: '09:00', gracePeriodMinutes: 15 };

describe('prototypeHash', () => {
  it('reproduces the prototype hash for a known input', () => {
    // a = 7; a = (7 * 31 + 'a'.charCodeAt(0)) >>> 0 = 314
    expect(prototypeHash('a')).toBe(314);
  });
});

describe('generateHistory', () => {
  const ahmedDecember = generateHistory({
    employeeKey: 'e1',
    from: '2026-12-01',
    to: '2026-12-13',
    calendar,
    policy,
    leaveDates: new Set(['2026-12-08', '2026-12-09']),
    overrides: AHMED_CALENDAR_OVERRIDES,
  });

  it("reproduces Ahmed's December calendar from the design", () => {
    expect(ahmedDecember.map((day) => [day.date, day.status])).toEqual([
      ['2026-12-01', 'present'],
      ['2026-12-02', 'present'],
      ['2026-12-03', 'late'],
      ['2026-12-06', 'present'],
      ['2026-12-07', 'present'],
      ['2026-12-10', 'present'],
      ['2026-12-13', 'absent'],
    ]);
  });

  it('gives late days a positive lateness past the grace period', () => {
    const lateDay = ahmedDecember.find((day) => day.status === 'late');
    expect(lateDay?.minutesLate).toBeGreaterThan(15);
  });

  it('never produces times for absent days', () => {
    const absentDay = ahmedDecember.find((day) => day.status === 'absent');
    expect(absentDay).toMatchObject({ checkIn: null, checkOut: null, minutesLate: 0 });
  });

  it('is deterministic', () => {
    const input = {
      employeeKey: 'e3',
      from: '2026-11-01',
      to: '2026-11-30',
      calendar,
      policy,
      leaveDates: new Set<string>(),
    };
    expect(generateHistory(input)).toEqual(generateHistory(input));
  });
});
