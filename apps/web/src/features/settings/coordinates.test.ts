import { describe, expect, it } from 'vitest';
import { parseDegrees, pointOf, samePoint, textsOf, typeCoordinate } from './coordinates';

const EMPTY = { latitude: '', longitude: '' };

describe('BUG-G1 typed office coordinates', () => {
  it('reads one number per box, and nothing else', () => {
    expect(parseDegrees(' 30.0444 ')).toBe(30.0444);
    expect(parseDegrees('-0.12345678')).toBe(-0.123457);
    expect(parseDegrees('30,04')).toBeNaN();
    expect(parseDegrees('north')).toBeNaN();
  });

  it('fills both boxes from a pasted pair, in either box', () => {
    const both = { latitude: '30.0444', longitude: '31.2357' };
    expect(typeCoordinate(EMPTY, 'latitude', '30.0444, 31.2357')).toEqual(both);
    expect(typeCoordinate(EMPTY, 'longitude', '30.0444،31.2357')).toEqual(both);
    expect(typeCoordinate(both, 'latitude', '29.9')).toEqual({ ...both, latitude: '29.9' });
  });

  it('treats two empty boxes as no office and a half-typed one as invalid', () => {
    expect(pointOf(EMPTY)).toBeNull();
    expect(pointOf({ latitude: '30.1', longitude: '' })?.longitude).toBeNaN();
  });

  it('tells a place chosen elsewhere from what is typed', () => {
    const cairo = { latitude: 30.0444, longitude: 31.2357 };
    expect(samePoint(pointOf(textsOf(cairo)), cairo)).toBe(true);
    expect(
      samePoint({ latitude: Number.NaN, longitude: 1 }, { latitude: Number.NaN, longitude: 1 }),
    ).toBe(true);
    expect(samePoint(cairo, null)).toBe(false);
  });
});
