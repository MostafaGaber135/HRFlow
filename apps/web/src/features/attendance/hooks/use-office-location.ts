// Watches the browser location to show "Inside office zone · 42 m" before checking in. Only a hint: the
// server measures the distance again on check-in and decides.
import { distanceMeters, type CheckInInput, type OfficeZone } from '@hrflow/shared';
import { useEffect, useState } from 'react';

/** Where the browser says the person is; what a check-in sends. */
export type LocationFix = Omit<CheckInInput, 'confirmDayOff'>;

export type OfficeLocation =
  | { state: 'locating' }
  | { state: 'denied' }
  | { state: 'unavailable' }
  | { state: 'located'; fix: LocationFix; distanceMeters: number | null; inside: boolean };

const SUPPORTED = typeof navigator !== 'undefined' && 'geolocation' in navigator;
const WATCH_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 30_000,
  timeout: 20_000,
};

function located(position: GeolocationPosition, office: OfficeZone | null): OfficeLocation {
  const fix = {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracyMeters: Math.max(1, Math.round(position.coords.accuracy)),
  };
  if (!office) return { state: 'located', fix, distanceMeters: null, inside: true };
  const distance = distanceMeters(fix, office);
  return {
    state: 'located',
    fix,
    distanceMeters: distance,
    inside: distance <= office.radiusMeters,
  };
}

/** `enabled` is false once the day is done: the design keeps showing the zone while checked in. */
export function useOfficeLocation(
  office: OfficeZone | null | undefined,
  enabled: boolean,
): OfficeLocation {
  const [location, setLocation] = useState<OfficeLocation>({ state: 'locating' });
  useEffect(() => {
    if (!enabled || office === undefined || !SUPPORTED) return undefined;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setLocation(located(position, office));
      },
      (error) => {
        setLocation({ state: error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable' });
      },
      WATCH_OPTIONS,
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [office, enabled]);
  return SUPPORTED ? location : { state: 'unavailable' };
}
