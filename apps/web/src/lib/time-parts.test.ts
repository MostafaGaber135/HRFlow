import { describe, expect, it } from 'vitest';
import { joinTime, splitTime } from './time-parts';

describe('12-hour time parts', () => {
  it.each([
    ['00:00', { hour: 12, minute: 0, half: 'am' }],
    ['09:15', { hour: 9, minute: 15, half: 'am' }],
    ['12:30', { hour: 12, minute: 30, half: 'pm' }],
    ['17:05', { hour: 5, minute: 5, half: 'pm' }],
    ['23:59', { hour: 11, minute: 59, half: 'pm' }],
  ] as const)('%s splits and joins back', (time, parts) => {
    expect(splitTime(time)).toEqual(parts);
    expect(joinTime(parts)).toBe(time);
  });
});
