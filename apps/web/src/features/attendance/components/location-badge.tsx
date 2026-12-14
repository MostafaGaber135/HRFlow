// The office-zone badge under the clock: inside (teal) or outside (amber) with the distance, or a neutral
// "finding your location" while the browser works. Nothing is shown when the office has no location set.
import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { distanceParts } from '../hooks/home-display';
import type { OfficeLocation } from '../hooks/use-office-location';

export function LocationBadge({
  location,
  officeSet,
}: {
  location: OfficeLocation;
  officeSet: boolean;
}) {
  const { t } = useTranslation('attendance');
  if (!officeSet) return null;
  if (location.state === 'locating') return <Badge icon={MapPin}>{t('locating')}</Badge>;
  if (location.state !== 'located' || location.distanceMeters === null) return null;
  const distance = distanceParts(location.distanceMeters);
  const label = `${t(location.inside ? 'insideZone' : 'outsideZone')} · ${t(distance.key, { value: distance.value })}`;
  return (
    <Badge tone={location.inside ? 'success' : 'warning'} icon={MapPin}>
      {label}
    </Badge>
  );
}
