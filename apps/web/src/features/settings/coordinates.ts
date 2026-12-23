// Office coordinates as people type or paste them: one number per box, or a "30.0444, 31.2357" pair copied from a map.
import type { GeoPoint } from '@hrflow/shared';

/** Six decimals are about 10 cm; more is noise. */
const COORDINATE_DECIMALS = 6;
const NUMBER = /^-?\d{1,3}(\.\d+)?$/;
const PAIR = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,،]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

export const roundDegrees = (degrees: number): number =>
  Number(degrees.toFixed(COORDINATE_DECIMALS));

/** NaN for anything that is not a plain number, so the form's schema refuses it. */
export function parseDegrees(text: string): number {
  const trimmed = text.trim();
  return NUMBER.test(trimmed) ? roundDegrees(Number(trimmed)) : Number.NaN;
}

export interface CoordinateTexts {
  latitude: string;
  longitude: string;
}

/** The two boxes after typing `text` in one of them; a pasted pair fills both. */
export function typeCoordinate(
  texts: CoordinateTexts,
  box: keyof CoordinateTexts,
  text: string,
): CoordinateTexts {
  const [, latitude, longitude] = PAIR.exec(text) ?? [];
  return latitude && longitude ? { latitude, longitude } : { ...texts, [box]: text };
}

export const textsOf = (point: GeoPoint | null | undefined): CoordinateTexts => ({
  latitude: point ? String(point.latitude) : '',
  longitude: point ? String(point.longitude) : '',
});

/** Two empty boxes mean "not placed"; anything half-typed or wrong stays in the point as NaN. */
export function pointOf({ latitude, longitude }: CoordinateTexts): GeoPoint | null {
  if (!latitude.trim() && !longitude.trim()) return null;
  return { latitude: parseDegrees(latitude), longitude: parseDegrees(longitude) };
}

export const samePoint = (a: GeoPoint | null, b: GeoPoint | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    Object.is(a.latitude, b.latitude) &&
    Object.is(a.longitude, b.longitude));
