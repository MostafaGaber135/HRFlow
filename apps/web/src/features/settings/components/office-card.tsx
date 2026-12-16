// Where the office is and how far from it people may check in: the map, the address, the radius and "Use my
// current location". The address is edited in the page's language.
import { GEOFENCE_RADIUS, MAX_ADDRESS_LENGTH } from '@hrflow/shared';
import { MapPin } from 'lucide-react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { GeofenceMap } from '@/components/hr/geofence-map';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { notify } from '@/components/ui/toast';
import { formatCoordinates } from '../format-coordinates';
import { useCurrentPosition } from '../hooks/use-current-position';
import type { SettingsForm } from '../hooks/use-settings-form';
import { SettingsCard } from './settings-card';

const CHANGED = { shouldDirty: true } as const;

function OfficeFields({ form, radius }: { form: SettingsForm; radius: number }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  return (
    <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
      <Field label={t('address')}>
        {(control) => (
          <Input
            key={locale}
            maxLength={MAX_ADDRESS_LENGTH}
            {...control}
            {...form.register(`workplace.address.${locale}`)}
          />
        )}
      </Field>
      <Field
        label={
          <>
            {t('radius')}: <b>{t('meters', { value: radius })}</b>
          </>
        }
        help={t('radiusHelp')}
      >
        {(control) => (
          <Slider
            {...control}
            {...GEOFENCE_RADIUS}
            value={radius}
            onValueChange={(value) => {
              form.setValue('workplace.radiusMeters', value, CHANGED);
            }}
          />
        )}
      </Field>
    </div>
  );
}

function LocateButton({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const { locate, locating } = useCurrentPosition(
    (point) => {
      form.setValue('workplace.office', point, CHANGED);
    },
    (problem) => {
      notify.danger(t(problem));
    },
  );
  return (
    <Button variant="outline" size="sm" disabled={locating} onClick={locate}>
      <Icon icon={MapPin} />
      {t('useMyLocation')}
    </Button>
  );
}

export function OfficeCard({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const [office, radius = GEOFENCE_RADIUS.min] = useWatch({
    control: form.control,
    name: ['workplace.office', 'workplace.radiusMeters'],
  });
  return (
    <SettingsCard title={t('office')}>
      {office ? (
        <GeofenceMap {...office} radiusMeters={radius} label={t('mapLabel')} />
      ) : (
        <EmptyState
          icon={MapPin}
          title={t('noOfficeTitle')}
          description={t('noOfficeBody')}
          className="rounded-lg border border-border bg-muted"
        />
      )}
      <OfficeFields form={form} radius={radius} />
      <div className="flex flex-wrap items-center gap-2.5">
        <LocateButton form={form} />
        {office ? (
          <span dir="ltr" className="text-caption font-normal text-ink-muted">
            {formatCoordinates(office)}
          </span>
        ) : null}
      </div>
    </SettingsCard>
  );
}
