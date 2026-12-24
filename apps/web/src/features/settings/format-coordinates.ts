// A point as people read it: "30.0074° N, 31.4913° E", or "30.0074° شمالًا، 31.4913° شرقًا".
import type { Locale, WorkplaceSettings } from '@hrflow/shared';

const DECIMALS = 4;
const SIDES = {
  ar: { north: 'شمالًا', south: 'جنوبًا', east: 'شرقًا', west: 'غربًا', comma: '،' },
  en: { north: 'N', south: 'S', east: 'E', west: 'W', comma: ',' },
} as const;

const part = (degrees: number, positive: string, negative: string) =>
  `${Math.abs(degrees).toFixed(DECIMALS)}° ${degrees < 0 ? negative : positive}`;

export function formatCoordinates(
  { latitude, longitude }: NonNullable<WorkplaceSettings['office']>,
  locale: Locale,
): string {
  const { north, south, east, west, comma } = SIDES[locale];
  return `${part(latitude, north, south)}${comma} ${part(longitude, east, west)}`;
}
