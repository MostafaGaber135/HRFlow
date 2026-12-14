// Pixel comparison for visual regression: pixelmatch over two PNGs, padding the smaller one so a size
// difference counts as mismatched pixels instead of being hidden. Returns the diff % and a diff image.
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/** Per-pixel color tolerance (pixelmatch default is 0.1); anti-aliasing is detected separately. */
export const PIXEL_COLOR_THRESHOLD = 0.1;
const PERCENT = 100;
const PADDING_RGBA = [255, 0, 255, 255] as const;

export interface ComparisonResult {
  width: number;
  height: number;
  mismatchedPixels: number;
  diffPercent: number;
  sizeMatches: boolean;
  diffPng: Buffer;
}

function padTo(image: PNG, width: number, height: number): PNG {
  const padded = new PNG({ width, height });
  for (let index = 0; index < padded.data.length; index += 4) {
    padded.data.set(PADDING_RGBA, index);
  }
  PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0);
  return padded;
}

export function comparePngs(
  expectedBuffer: Buffer,
  actualBuffer: Buffer,
  threshold = PIXEL_COLOR_THRESHOLD,
): ComparisonResult {
  const expected = PNG.sync.read(expectedBuffer);
  const actual = PNG.sync.read(actualBuffer);
  const width = Math.max(expected.width, actual.width);
  const height = Math.max(expected.height, actual.height);
  const diff = new PNG({ width, height });
  const mismatchedPixels = pixelmatch(
    padTo(expected, width, height).data,
    padTo(actual, width, height).data,
    diff.data,
    width,
    height,
    { threshold },
  );
  return {
    width,
    height,
    mismatchedPixels,
    diffPercent: (mismatchedPixels / (width * height)) * PERCENT,
    sizeMatches: expected.width === actual.width && expected.height === actual.height,
    diffPng: PNG.sync.write(diff),
  };
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MASK_RGBA = [128, 128, 128, 255] as const;

/** Paints CSS-pixel regions one flat color (scaled by the device pixel ratio), so content that belongs to a
 * later phase is left out of the comparison on both sides. */
export function maskRegions(pngBuffer: Buffer, regions: readonly Region[], scale: number): Buffer {
  const image = PNG.sync.read(pngBuffer);
  for (const region of regions) {
    const left = Math.max(0, Math.floor(region.x * scale));
    const top = Math.max(0, Math.floor(region.y * scale));
    const right = Math.min(image.width, Math.ceil((region.x + region.width) * scale));
    const bottom = Math.min(image.height, Math.ceil((region.y + region.height) * scale));
    for (let row = top; row < bottom; row += 1) {
      for (let column = left; column < right; column += 1) {
        image.data.set(MASK_RGBA, (row * image.width + column) * 4);
      }
    }
  }
  return PNG.sync.write(image);
}

/**
 * The part of a screenshot inside `region` (CSS pixels), as a PNG of its own. The origin is snapped to whole
 * CSS pixels, as Chrome paints a box laid out at half a pixel (a centred phone frame at y = 98.5 paints at 99).
 */
export function cropPng(pngBuffer: Buffer, region: Region, scale: number): Buffer {
  const image = PNG.sync.read(pngBuffer);
  const left = Math.round(region.x) * scale;
  const top = Math.round(region.y) * scale;
  const width = Math.round(region.width * scale);
  const height = Math.round(region.height * scale);
  const out = new PNG({ width, height });
  PNG.bitblt(image, out, left, top, width, height, 0, 0);
  return PNG.sync.write(out);
}
