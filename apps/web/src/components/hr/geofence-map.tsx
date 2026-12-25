// The office on a Leaflet map with its check-in circle drawn to scale; the circle follows `radiusMeters` live. A click
// on the map picks a new place. Until there is one the map shows Cairo.
// Tiles come from VITE_MAP_TILE_URL (OpenStreetMap by default). The map itself never mirrors in Arabic.
import 'leaflet/dist/leaflet.css';
import './geofence-map.css';
import type { GeoPoint } from '@hrflow/shared';
import { control, type LatLngExpression } from 'leaflet';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Circle, CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';

const TILE_URL: string =
  import.meta.env.VITE_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
/** The closest zoom at which the whole circle fits the 260px high map. */
const CLOSE_ZOOM = 17;
const MIDDLE_ZOOM = 16;
const FAR_ZOOM = 15;
const CLOSE_MAX_RADIUS = 110;
const MIDDLE_MAX_RADIUS = 230;
const CENTER_DOT_RADIUS = 9;
/** Shown while the office is not placed: Cairo, with most of its districts in view. */
const START_CENTER: LatLngExpression = [30.0444, 31.2357];
const START_ZOOM = 11;
const CIRCLE_STYLE = {
  color: 'var(--primary)',
  fillColor: 'var(--primary)',
  fillOpacity: 0.12,
  weight: 2,
  dashArray: '6 5',
};
const CENTER_STYLE = {
  color: 'var(--surface)',
  fillColor: 'var(--primary)',
  fillOpacity: 1,
  weight: 3,
};

interface GeofenceMapProps {
  office: GeoPoint | null;
  radiusMeters: number;
  label: string;
  onPick: (point: GeoPoint) => void;
}

function zoomFor(radiusMeters: number): number {
  if (radiusMeters <= CLOSE_MAX_RADIUS) return CLOSE_ZOOM;
  return radiusMeters <= MIDDLE_MAX_RADIUS ? MIDDLE_ZOOM : FAR_ZOOM;
}

/** Moves the map when the office moves or the circle no longer fits. */
function FollowOffice({
  latitude,
  longitude,
  zoom,
}: Record<'latitude' | 'longitude' | 'zoom', number>) {
  const map = useMap();
  useEffect(() => {
    map.setView([latitude, longitude], zoom);
  }, [map, latitude, longitude, zoom]);
  return null;
}

/** Leaflet lets people pan past the date line; the point is brought back to −180…180. */
function PickPlace({ onPick }: Pick<GeofenceMapProps, 'onPick'>) {
  useMapEvents({
    click: ({ latlng }) => {
      const { lat, lng } = latlng.wrap();
      onPick({ latitude: lat, longitude: lng });
    },
  });
  return null;
}

/** Leaflet's own zoom buttons and scale, with their words in the language on screen. */
function MapControls() {
  const map = useMap();
  const { t } = useTranslation('settings');
  useEffect(() => {
    const units: Record<string, string> = { m: t('map.meters'), km: t('map.kilometers') };
    const zoom = control.zoom({ zoomInTitle: t('map.zoomIn'), zoomOutTitle: t('map.zoomOut') });
    const scale = control.scale({ imperial: false });
    const nameUnits = () => {
      for (const line of scale.getContainer()?.children ?? [])
        line.textContent = line.textContent.replace(/[a-z]+$/, (unit) => units[unit] ?? unit);
    };
    zoom.addTo(map);
    scale.addTo(map);
    nameUnits();
    // After the scale's own listener, which writes the number and the unit again.
    map.on('move', nameUnits);
    return () => {
      map.off('move', nameUnits);
      zoom.remove();
      scale.remove();
    };
  }, [map, t]);
  return null;
}

/**
 * Who made the map. A new control for each language: Leaflet counts the credits its layers bring, and one counted twice
 * stayed next to its translation. So the tile layer brings none.
 */
function MapCredit() {
  const map = useMap();
  const { t } = useTranslation('settings');
  const credit = t('map.credit');
  useEffect(() => {
    const line = control.attribution({ prefix: false }).addAttribution(credit).addTo(map);
    return () => {
      line.remove();
    };
  }, [map, credit]);
  return null;
}

function OfficeCircle({ office, radiusMeters }: { office: GeoPoint; radiusMeters: number }) {
  const center: LatLngExpression = [office.latitude, office.longitude];
  return (
    <>
      <Circle center={center} radius={radiusMeters} pathOptions={CIRCLE_STYLE} />
      <CircleMarker center={center} radius={CENTER_DOT_RADIUS} pathOptions={CENTER_STYLE} />
      <FollowOffice {...office} zoom={zoomFor(radiusMeters)} />
    </>
  );
}

export function GeofenceMap({ office, radiusMeters, label, onPick }: GeofenceMapProps) {
  return (
    <div
      role="region"
      aria-label={label}
      dir="ltr"
      className="isolate h-65 overflow-hidden rounded-lg border border-border"
    >
      <MapContainer
        center={office ? [office.latitude, office.longitude] : START_CENTER}
        zoom={office ? zoomFor(radiusMeters) : START_ZOOM}
        scrollWheelZoom={false}
        attributionControl={false}
        zoomControl={false}
        className="size-full cursor-crosshair! bg-muted! font-[inherit]!"
      >
        <TileLayer url={TILE_URL} />
        <MapCredit />
        <MapControls />
        <PickPlace onPick={onPick} />
        {office ? <OfficeCircle office={office} radiusMeters={radiusMeters} /> : null}
      </MapContainer>
    </div>
  );
}
