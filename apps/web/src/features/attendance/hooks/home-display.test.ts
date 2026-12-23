import { describe, expect, it } from 'vitest';
import {
  clockFace,
  dayState,
  distanceParts,
  formatClockTime,
  greetingKey,
  isBeforeWorkEnd,
} from './home-display';

const CAIRO = 'Africa/Cairo';
const MORNING = new Date('2026-12-14T06:52:10Z');

describe('home display', () => {
  it('splits the Cairo time for the big clock', () => {
    expect(clockFace(MORNING, CAIRO, 'en')).toEqual({
      hoursMinutes: '08:52',
      seconds: '10',
      meridiem: 'AM',
    });
    expect(clockFace(new Date('2026-12-14T11:05:09Z'), CAIRO, 'ar')).toEqual({
      hoursMinutes: '01:05',
      seconds: '09',
      meridiem: 'م',
    });
  });

  it('greets by the company time of day', () => {
    expect(greetingKey(MORNING, CAIRO)).toBe('greetingMorning');
    expect(greetingKey(new Date('2026-12-14T13:00:00Z'), CAIRO)).toBe('greetingAfternoon');
    expect(greetingKey(new Date('2026-12-14T16:00:00Z'), CAIRO)).toBe('greetingEvening');
  });

  it('knows the day state from the record', () => {
    expect(dayState(null)).toBe('out');
    const record = {
      status: 'present' as const,
      checkInAt: MORNING.toISOString(),
      checkOutAt: null,
      minutesLate: 0,
      workedOnDayOff: false,
      leftEarly: false,
    };
    expect(dayState(record)).toBe('in');
    expect(dayState({ ...record, checkOutAt: MORNING.toISOString() })).toBe('done');
    expect(dayState({ ...record, status: 'absent', checkInAt: null })).toBe('out');
  });

  it('BUG-D6 asks before an early check-out, on working days only', () => {
    const today = { dayOff: null, workEnd: '17:00', timeZone: CAIRO };
    expect(isBeforeWorkEnd(today, new Date('2026-12-14T14:59:00Z'))).toBe(true);
    expect(isBeforeWorkEnd(today, new Date('2026-12-14T15:00:00Z'))).toBe(false);
    expect(isBeforeWorkEnd({ ...today, dayOff: 'weekend' }, MORNING)).toBe(false);
  });

  it('words distances and working hours', () => {
    expect(distanceParts(42)).toEqual({ key: 'meters', value: '42' });
    expect(distanceParts(1830)).toEqual({ key: 'kilometers', value: '1.8' });
    expect(formatClockTime('17:00', 'en')).toBe('05:00 PM');
    expect(formatClockTime('09:00', 'ar')).toBe('09:00 ص');
  });
});
