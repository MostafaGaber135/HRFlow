import { describe, expect, it } from 'vitest';
import { dateTicks, rateTicks } from './trend-scale';

describe('rateTicks', () => {
  it.each([
    [
      [91.9, 94.6],
      [80, 85, 90, 95, 100],
    ],
    [
      [79.9, 94.6],
      [60, 70, 80, 90, 100],
    ],
    [[0], [0, 25, 50, 75, 100]],
    [[], [80, 85, 90, 95, 100]],
  ])('%j -> %j', (rates, expected) => {
    expect(rateTicks(rates)).toEqual(expected);
  });
});

describe('dateTicks', () => {
  it('keeps every date of a short period and at most seven of a long one', () => {
    const dates = Array.from({ length: 22 }, (_, index) => String(index));
    expect(dateTicks(dates.slice(0, 5))).toHaveLength(5);
    expect(dateTicks(dates)).toEqual(['0', '4', '8', '12', '16', '20']);
    expect(dateTicks([])).toEqual([]);
  });
});
