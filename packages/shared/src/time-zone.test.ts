import { describe, expect, it } from 'vitest';
import {
  clockTimeInTimeZone,
  isoDateInTimeZone,
  timeZoneOffsetMinutes,
  zonedTimeToUtc,
} from './time-zone.js';

const CAIRO = 'Africa/Cairo';

describe('zonedTimeToUtc', () => {
  it('converts a Cairo winter morning (UTC+2)', () => {
    expect(zonedTimeToUtc('2026-12-14', '08:41', CAIRO).toISOString()).toBe(
      '2026-12-14T06:41:00.000Z',
    );
  });

  it('converts a Cairo summer morning (daylight saving, UTC+3)', () => {
    expect(zonedTimeToUtc('2026-07-01', '09:00', CAIRO).toISOString()).toBe(
      '2026-07-01T06:00:00.000Z',
    );
  });
});

describe('timeZoneOffsetMinutes', () => {
  it('is +120 in December in Cairo', () => {
    expect(timeZoneOffsetMinutes(new Date('2026-12-14T06:00:00Z'), CAIRO)).toBe(120);
  });
});

describe('isoDateInTimeZone', () => {
  it('uses the Cairo date, not the UTC date, just after local midnight', () => {
    expect(isoDateInTimeZone(new Date('2026-12-13T22:30:00Z'), CAIRO)).toBe('2026-12-14');
  });
});

describe('clockTimeInTimeZone', () => {
  it('reads the Cairo wall clock of an instant', () => {
    expect(clockTimeInTimeZone(new Date('2026-12-14T06:52:10Z'), 'Africa/Cairo')).toBe('08:52');
    expect(clockTimeInTimeZone(new Date('2026-12-13T22:05:00Z'), 'Africa/Cairo')).toBe('00:05');
  });
});
