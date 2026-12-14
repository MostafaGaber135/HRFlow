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

export function comparePngs(expectedBuffer: Buffer, actualBuffer: Buffer): ComparisonResult {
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
    { threshold: PIXEL_COLOR_THRESHOLD },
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
