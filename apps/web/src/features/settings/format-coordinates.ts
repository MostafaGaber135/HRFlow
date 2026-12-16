// A point as people read it: "30.0074° N, 31.4913° E".
import type { WorkplaceSettings } from '@hrflow/shared';

const DECIMALS = 4;
const part = (degrees: number, positive: string, negative: string) =>
  `${Math.abs(degrees).toFixed(DECIMALS)}° ${degrees < 0 ? negative : positive}`;

export function formatCoordinates({
  latitude,
  longitude,
}: NonNullable<WorkplaceSettings['office']>): string {
  return `${part(latitude, 'N', 'S')}, ${part(longitude, 'E', 'W')}`;
}
