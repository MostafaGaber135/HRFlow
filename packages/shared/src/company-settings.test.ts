// What company settings accept: at least one working day, hours in order, and a radius on the slider's steps.
import { describe, expect, it } from 'vitest';
import { updateCompanySettingsSchema } from './index.js';

const workplace = {
  workingWeekdays: [0, 1, 2, 3, 4],
  workStart: '09:00',
  workEnd: '17:00',
  gracePeriodMinutes: 15,
  address: { ar: '', en: 'Cairo' },
  officeRestricted: true,
  office: { latitude: 30.0074, longitude: 31.4913 },
  radiusMeters: 150,
};
const accepts = (change: object) =>
  updateCompanySettingsSchema.safeParse({ workplace: { ...workplace, ...change } }).success;

describe('updateCompanySettingsSchema', () => {
  it("accepts the design's settings and an office that is not placed yet", () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ office: null })).toBe(true);
  });

  it.each([
    ['no working day', { workingWeekdays: [] }],
    ['a repeated working day', { workingWeekdays: [0, 0] }],
    ['an end before the start', { workEnd: '08:00' }],
    ['a grace period over an hour', { gracePeriodMinutes: 61 }],
    ['a radius under 50 m', { radiusMeters: 40 }],
    ['a radius over 400 m', { radiusMeters: 410 }],
    ['a radius between steps', { radiusMeters: 155 }],
    ['an impossible latitude', { office: { latitude: 91, longitude: 0 } }],
  ])('refuses %s', (_name, change) => {
    expect(accepts(change)).toBe(false);
  });

  it('needs at least one part', () => {
    expect(updateCompanySettingsSchema.safeParse({}).success).toBe(false);
  });
});
