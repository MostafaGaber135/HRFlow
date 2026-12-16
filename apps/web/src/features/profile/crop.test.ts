import { describe, expect, it } from 'vitest';
import { clampCrop, shownSize, sourceSquare, START_CROP } from './crop';

const WIDE = { width: 400, height: 200 };

describe('picture crop', () => {
  it('starts with the largest centred square', () => {
    expect(sourceSquare(WIDE, START_CROP)).toEqual({ side: 200, left: 100, top: 0 });
    expect(shownSize(WIDE, 1)).toEqual({ width: 2, height: 1 });
  });
  it('never shows an empty edge', () => {
    const far = clampCrop(WIDE, { zoom: 1, x: 9, y: 9 });
    expect(far).toEqual({ zoom: 1, x: 0.5, y: 0 });
    expect(sourceSquare(WIDE, far)).toEqual({ side: 200, left: 0, top: 0 });
    const zoomed = clampCrop(WIDE, { zoom: 2, x: -9, y: -9 });
    const { side, left, top } = sourceSquare(WIDE, zoomed);
    expect([left + side, top + side]).toEqual([400, 200]);
  });
  it('keeps the zoom within its limits', () => {
    expect(clampCrop(WIDE, { zoom: 0.2, x: 0, y: 0 }).zoom).toBe(1);
    expect(clampCrop(WIDE, { zoom: 50, x: 0, y: 0 }).zoom).toBe(3);
  });
});
