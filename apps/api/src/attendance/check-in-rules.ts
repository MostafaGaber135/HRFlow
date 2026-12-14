// The server-side checks behind a check-in: the reported fix must be precise enough and inside the office zone.
// A browser location can be faked, so the result is also stored (distance, accuracy, IP) for later review.
import {
  MAX_LOCATION_ACCURACY_METERS,
  distanceMeters,
  type CheckInInput,
  type OfficeZone,
} from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';

export interface LocationCheck {
  /** null when the company has not placed its office, so the zone is not enforced. */
  distanceMeters: number | null;
}

export function checkLocation(input: CheckInInput, office: OfficeZone | null): LocationCheck {
  if (!office) return { distanceMeters: null };
  if (input.accuracyMeters > MAX_LOCATION_ACCURACY_METERS)
    throw new ApiException('LOCATION_INACCURATE');
  const distance = distanceMeters(input, office);
  if (distance > office.radiusMeters) throw new ApiException('OUTSIDE_OFFICE_ZONE');
  return { distanceMeters: distance };
}
