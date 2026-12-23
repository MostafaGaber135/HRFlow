import { describe, expect, it } from 'vitest';
import { classifyArrival, minutesSinceMidnight, shiftMinutes } from './attendance-rules.js';
import { DEFAULT_WORK_START, GRACE_PERIOD_MINUTES } from './policy-defaults.js';

const policy = { workStart: DEFAULT_WORK_START, gracePeriodMinutes: GRACE_PERIOD_MINUTES };

describe('classifyArrival', () => {
  it('is present when arriving early', () => {
    expect(classifyArrival('08:41', policy)).toEqual({ status: 'present', minutesLate: 0 });
  });

  it('is present exactly at the end of the grace period (09:15)', () => {
    expect(classifyArrival('09:15', policy)).toEqual({ status: 'present', minutesLate: 0 });
  });

  it('is late one minute after the grace period', () => {
    expect(classifyArrival('09:16', policy)).toEqual({ status: 'late', minutesLate: 16 });
  });

  it('counts lateness from work start, as in the sample (09:34)', () => {
    expect(classifyArrival('09:34', policy)).toEqual({ status: 'late', minutesLate: 34 });
  });
});

describe('minutesSinceMidnight', () => {
  it('rejects malformed times', () => {
    expect(() => minutesSinceMidnight('9:5')).toThrow();
    expect(() => minutesSinceMidnight('24:00')).toThrow();
  });
});

describe('BUG-D6 shiftMinutes', () => {
  it('is the length of the working day in Company settings', () => {
    expect(shiftMinutes({ workStart: '09:00', workEnd: '17:00' })).toBe(480);
    expect(shiftMinutes({ workStart: '08:30', workEnd: '16:00' })).toBe(450);
  });
});
