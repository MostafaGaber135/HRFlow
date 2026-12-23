import { describe, expect, it } from 'vitest';
import { trackingStart } from './tracking-start.js';

const COMPANY = { timeZone: 'Africa/Cairo', companyCreatedOn: '2026-03-01' };
const person = (joinedOn: string, createdAt: string) => ({
  joinedOn: new Date(`${joinedOn}T00:00:00Z`),
  createdAt: new Date(createdAt),
});

describe('BUG-D1 trackingStart', () => {
  it('is the latest of the hire date, the day the person was added and the company creation', () => {
    expect(trackingStart(person('2026-05-10', '2026-04-01T09:00:00Z'), COMPANY)).toBe('2026-05-10');
    expect(trackingStart(person('2020-01-01', '2026-04-01T09:00:00Z'), COMPANY)).toBe('2026-04-01');
    expect(trackingStart(person('2020-01-01', '2026-01-01T09:00:00Z'), COMPANY)).toBe('2026-03-01');
  });

  it("reads the day a person was added in the company's time zone", () => {
    expect(trackingStart(person('2020-01-01', '2026-04-01T23:30:00Z'), COMPANY)).toBe('2026-04-02');
  });
});
