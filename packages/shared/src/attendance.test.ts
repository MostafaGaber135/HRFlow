import { describe, expect, it } from 'vitest';
import {
  checkInInputSchema,
  distanceMeters,
  monthAttendanceQuerySchema,
  teamAttendanceQuerySchema,
  workedMinutes,
} from './attendance.js';

const OFFICE = { latitude: 30.0444, longitude: 31.2357 };

describe('distanceMeters', () => {
  it('is zero at the same point', () => {
    expect(distanceMeters(OFFICE, OFFICE)).toBe(0);
  });

  it('measures about 111 m per 0.001 degree of latitude', () => {
    expect(distanceMeters(OFFICE, { ...OFFICE, latitude: OFFICE.latitude + 0.001 })).toBe(111);
  });

  it('measures Cairo to Alexandria at about 180 km', () => {
    const alexandria = { latitude: 31.2001, longitude: 29.9187 };
    expect(Math.round(distanceMeters(OFFICE, alexandria) / 1000)).toBe(180);
  });
});

describe('workedMinutes', () => {
  const checkIn = new Date('2026-12-14T06:41:00Z');

  it('counts until check-out', () => {
    expect(workedMinutes(checkIn, new Date('2026-12-14T15:05:00Z'), new Date())).toBe(504);
  });

  it('counts until now while still checked in, and never goes negative', () => {
    expect(workedMinutes(checkIn, null, new Date('2026-12-14T06:52:30Z'))).toBe(11);
    expect(workedMinutes(checkIn, null, new Date('2026-12-14T06:00:00Z'))).toBe(0);
  });
});

describe('check-in input', () => {
  it('accepts a browser fix and rejects impossible coordinates', () => {
    expect(checkInInputSchema.safeParse({ ...OFFICE, accuracyMeters: 12 }).success).toBe(true);
    expect(
      checkInInputSchema.safeParse({ ...OFFICE, latitude: 91, accuracyMeters: 12 }).success,
    ).toBe(false);
    expect(checkInInputSchema.safeParse({ ...OFFICE, accuracyMeters: 0 }).success).toBe(false);
  });
});

describe('query schemas', () => {
  it('reads "all" filters as no filter', () => {
    expect(teamAttendanceQuerySchema.parse({ status: 'all', departmentId: '' })).toEqual({});
  });

  it('BUG-D7 accepts every status shown and worked on a day off, and rejects unknown ones', () => {
    for (const status of ['none', 'weekend', 'holiday', 'workedOnDayOff'])
      expect(teamAttendanceQuerySchema.parse({ status }).status).toBe(status);
    expect(teamAttendanceQuerySchema.safeParse({ status: 'untracked' }).success).toBe(false);
  });

  it('wants a YYYY-MM month', () => {
    expect(monthAttendanceQuerySchema.safeParse({ month: '2026-12' }).success).toBe(true);
    expect(monthAttendanceQuerySchema.safeParse({ month: '2026-13' }).success).toBe(false);
  });
});
