// The server-side checks behind a check-in: the reported fix must be precise enough and inside the office zone.
// A browser location can be faked, so the result is also stored (distance, accuracy, IP) for later review.
import {
  MAX_LOCATION_ACCURACY_METERS,
  distanceMeters,
  locationFixSchema,
  type CheckInInput,
  type LocationFix,
  type OfficeZone,
} from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';

export interface LocationCheck {
  /** Both are null while the zone is not enforced (no office, or its restriction is off): nothing is stored then. */
  fix: LocationFix | null;
  distanceMeters: number | null;
}

export function checkLocation(input: CheckInInput, office: OfficeZone | null): LocationCheck {
  if (!office) return { fix: null, distanceMeters: null };
  const { data: fix } = locationFixSchema.safeParse(input);
  if (!fix || fix.accuracyMeters > MAX_LOCATION_ACCURACY_METERS)
    throw new ApiException('LOCATION_INACCURATE');
  const distance = distanceMeters(fix, office);
  if (distance > office.radiusMeters) throw new ApiException('OUTSIDE_OFFICE_ZONE');
  return { fix, distanceMeters: distance };
}
