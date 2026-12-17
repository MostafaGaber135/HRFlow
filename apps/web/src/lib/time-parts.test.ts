import { describe, expect, it } from 'vitest';
import { joinTime, parseTime, splitTime } from './time-parts';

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

describe('reading a typed time', () => {
  it.each([
    ['9', '09:00'],
    ['9:30', '09:30'],
    ['0930', '09:30'],
    ['123', '01:23'],
    ['21:30', '21:30'],
    ['0:05', '00:05'],
    ['9:30 pm', '21:30'],
    ['9:30PM', '21:30'],
    ['12:00 am', '00:00'],
    ['12:15 p.m.', '12:15'],
    ['09:00 ص', '09:00'],
    ['05:30 م', '17:30'],
    ['٩:٣٠ م', '21:30'],
    ['  7.45 am ', '07:45'],
  ])('"%s" is %s', (typed, time) => {
    expect(parseTime(typed)).toBe(time);
  });

  it.each(['', 'soon', '24:00', '9:60', '13:00 pm', '0:30 am', '9:3', '12345'])(
    '"%s" is not a time',
    (typed) => {
      expect(parseTime(typed)).toBeNull();
    },
  );
});
