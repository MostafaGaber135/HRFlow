// @vitest-environment node
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { comparePngs } from './compare';

function solidPng(width: number, height: number, rgba: [number, number, number, number]): Buffer {
  const image = new PNG({ width, height });
  for (let index = 0; index < image.data.length; index += 4) {
    image.data.set(rgba, index);
  }
  return PNG.sync.write(image);
}

const WHITE: [number, number, number, number] = [255, 255, 255, 255];
const INDIGO: [number, number, number, number] = [67, 56, 202, 255];

describe('comparePngs', () => {
  it('reports 0% for identical images', () => {
    const image = solidPng(10, 10, WHITE);
    expect(comparePngs(image, image)).toMatchObject({ diffPercent: 0, sizeMatches: true });
  });

  it('reports 100% for completely different colors', () => {
    expect(comparePngs(solidPng(10, 10, WHITE), solidPng(10, 10, INDIGO)).diffPercent).toBe(100);
  });

  it('counts the missing area when sizes differ instead of hiding it', () => {
    const result = comparePngs(solidPng(10, 10, WHITE), solidPng(10, 5, WHITE));
    expect(result.sizeMatches).toBe(false);
    expect(result.diffPercent).toBe(50);
  });
});
