// Where the office is and whether people may check in only near it. The office is placed by clicking the map, typing
// (or pasting) its coordinates, or from this device's position. The address is edited in the page's language.
import { GEOFENCE_RADIUS, geoPointSchema, MAX_ADDRESS_LENGTH, type GeoPoint } from '@hrflow/shared';
import { MapPin } from 'lucide-react';
import { useId, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { GeofenceMap } from '@/components/hr/geofence-map';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { Slider } from '@/components/ui/slider';
import { notify } from '@/components/ui/toast';
import {
  pointOf,
  roundDegrees,
  samePoint,
  textsOf,
  typeCoordinate,
  type CoordinateTexts,
} from '../coordinates';
import { formatCoordinates } from '../format-coordinates';
import { useCurrentPosition } from '../hooks/use-current-position';
import type { SettingsForm } from '../hooks/use-settings-form';
import { SettingsCard } from './settings-card';

const CHANGED = { shouldDirty: true } as const;

/** Any way of placing the office; an error already on screen goes once the place is right. */
function placeOffice(form: SettingsForm, point: GeoPoint | null): void {
  form.setValue('workplace.office', point, {
    ...CHANGED,
    shouldValidate: form.formState.isSubmitted,
  });
}

function RestrictionSwitch({ form, on }: { form: SettingsForm; on: boolean }) {
  const { t } = useTranslation('settings');
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="grid gap-0.5">
        <label htmlFor={id} className="text-label">
          {t('officeRestricted')}
        </label>
        <span id={`${id}-help`} className="text-caption font-normal text-ink-muted">
          {t(on ? 'officeRestrictedOn' : 'officeRestrictedOff')}
        </span>
      </span>
      <Switch
        id={id}
        aria-describedby={`${id}-help`}
        checked={on}
        onCheckedChange={(checked) => {
          form.setValue('workplace.officeRestricted', checked, CHANGED);
        }}
      />
    </div>
  );
}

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

/** Keeps what is typed, and follows a place chosen on the map or from this device. */
function useCoordinateTexts(office: GeoPoint | null) {
  const [texts, setTexts] = useState(() => textsOf(office));
  if (!samePoint(pointOf(texts), office)) setTexts(textsOf(office));
  return [texts, setTexts] as const;
}

function CoordinateFields({ form, office }: { form: SettingsForm; office: GeoPoint | null }) {
  const { t } = useTranslation('settings');
  const [texts, setTexts] = useCoordinateTexts(office);
  const errors = form.formState.errors.workplace?.office;
  const box = (name: keyof CoordinateTexts) => (
    <Field label={t(name)} error={errors?.[name] && t(`${name}Invalid`)}>
      {(control) => (
        <Input
          {...control}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          value={texts[name]}
          onChange={(event) => {
            const next = typeCoordinate(texts, name, event.target.value);
            setTexts(next);
            placeOffice(form, pointOf(next));
          }}
        />
      )}
    </Field>
  );
  return (
    <div className="grid grid-cols-2 gap-4">
      {box('latitude')}
      {box('longitude')}
    </div>
  );
}

function LocateButton({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const { locate, locating } = useCurrentPosition(
    (point) => {
      placeOffice(form, point);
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

function PlaceTools({ form, office }: { form: SettingsForm; office: GeoPoint | null }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <LocateButton form={form} />
      <span className="text-caption font-normal text-ink-muted">{t('placeHelp')}</span>
      {office ? (
        <span className="ms-auto text-caption font-normal text-ink-muted">
          {formatCoordinates(office, locale)}
        </span>
      ) : null}
    </div>
  );
}

export function OfficeCard({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const [office = null, radius = GEOFENCE_RADIUS.min, restricted = true] = useWatch({
    control: form.control,
    name: ['workplace.office', 'workplace.radiusMeters', 'workplace.officeRestricted'],
  });
  const placed = geoPointSchema.safeParse(office).success ? office : null;
  return (
    <SettingsCard title={t('office')}>
      <RestrictionSwitch form={form} on={restricted} />
      {restricted && !office ? (
        <Note tone="info" icon={MapPin}>
          {t('noOffice')}
        </Note>
      ) : null}
      <GeofenceMap
        office={placed}
        radiusMeters={radius}
        label={t('mapLabel')}
        onPick={({ latitude, longitude }) => {
          placeOffice(form, {
            latitude: roundDegrees(latitude),
            longitude: roundDegrees(longitude),
          });
        }}
      />
      <PlaceTools form={form} office={placed} />
      <CoordinateFields form={form} office={office} />
      <OfficeFields form={form} radius={radius} />
    </SettingsCard>
  );
}
