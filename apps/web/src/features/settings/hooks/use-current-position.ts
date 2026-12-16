// Reads this device's position once, for placing the office. A rough fix (over 100 m) is refused: the check-in
// circle would be drawn around the wrong building.
import type { WorkplaceSettings } from '@hrflow/shared';
import { useState } from 'react';

type OfficePoint = NonNullable<WorkplaceSettings['office']>;
export type PositionProblem = 'locationDenied' | 'locationInaccurate' | 'locationUnavailable';

const MAX_ACCURACY_METERS = 100;
const TIMEOUT_MS = 20_000;
/** Six decimals are about 10 cm; more is noise. */
const COORDINATE_DECIMALS = 6;
const rounded = (degrees: number) => Number(degrees.toFixed(COORDINATE_DECIMALS));

export function useCurrentPosition(
  onFound: (point: OfficePoint) => void,
  onProblem: (problem: PositionProblem) => void,
) {
  const [locating, setLocating] = useState(false);
  const locate = () => {
    if (!('geolocation' in navigator)) {
      onProblem('locationUnavailable');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (coords.accuracy > MAX_ACCURACY_METERS) onProblem('locationInaccurate');
        else onFound({ latitude: rounded(coords.latitude), longitude: rounded(coords.longitude) });
      },
      (error) => {
        setLocating(false);
        onProblem(
          error.code === error.PERMISSION_DENIED ? 'locationDenied' : 'locationUnavailable',
        );
      },
      { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: 0 },
    );
  };
  return { locate, locating };
}
