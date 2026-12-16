import { describe, expect, it } from 'vitest';
import { formatCount } from './count-badge';

describe('formatCount', () => {
  it.each([
    [1, '1'],
    [99, '99'],
    [100, '99+'],
    [4321, '99+'],
  ])('%i shows %s', (count, text) => {
    expect(formatCount(count)).toBe(text);
  });
});
