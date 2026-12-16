import { describe, expect, it } from 'vitest';
import { dateTicks } from './trend-scale';

describe('dateTicks', () => {
  it('keeps every date of a short period and at most seven of a long one', () => {
    const dates = Array.from({ length: 22 }, (_, index) => String(index));
    expect(dateTicks(dates.slice(0, 5))).toHaveLength(5);
    expect(dateTicks(dates)).toEqual(['0', '4', '8', '12', '16', '20']);
    expect(dateTicks([])).toEqual([]);
  });
});
