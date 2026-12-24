// Working days, start and end of the working day, and the grace period after which a check-in counts as late.
import { MAX_GRACE_PERIOD_MINUTES } from '@hrflow/shared';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RequiredMark } from '@/components/ui/required-legend';
import { TimePicker } from '@/components/ui/time-picker';
import { ToggleChip } from '@/components/ui/toggle-chip';
import { WEEKDAYS } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import type { SettingsForm } from '../hooks/use-settings-form';
import { SettingsCard } from './settings-card';

/** In order, so a day switched off and on again is not a change. */
const withDay = (days: readonly number[], weekday: number, on: boolean) =>
  on
    ? [...days, weekday].sort((first, second) => first - second)
    : days.filter((chosen) => chosen !== weekday);

function WorkingDays({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  const invalid = form.formState.errors.workplace?.workingWeekdays !== undefined;
  return (
    <Controller
      control={form.control}
      name="workplace.workingWeekdays"
      render={({ field: { value = [], onChange } }) => (
        <div role="group" aria-label={t('workingDays')} className="grid gap-1.5">
          <span className="flex text-label">
            {t('workingDays')}
            <RequiredMark />
          </span>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS[locale].map((name, weekday) => (
              <ToggleChip
                key={name}
                pressed={value.includes(weekday)}
                onPressedChange={(pressed) => {
                  onChange(withDay(value, weekday, pressed));
                }}
              >
                {name}
              </ToggleChip>
            ))}
          </div>
          <span
            role={invalid ? 'alert' : undefined}
            className={cn(
              'text-caption font-normal text-ink-muted',
              invalid && 'font-medium text-danger',
            )}
          >
            {invalid ? t('workingDaysRequired') : t('workingDaysHelp')}
          </span>
        </div>
      )}
    />
  );
}

interface TimeFieldProps {
  form: SettingsForm;
  name: 'workplace.workStart' | 'workplace.workEnd';
  label: string;
  error?: string;
}

function TimeField({ form, name, label, error }: TimeFieldProps) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field: { value = '', onChange } }) => (
        <Field label={label} required error={error}>
          {(control) => <TimePicker {...control} label={label} value={value} onChange={onChange} />}
        </Field>
      )}
    />
  );
}

export function WorkingHoursCard({ form }: { form: SettingsForm }) {
  const { t } = useTranslation('settings');
  const errors = form.formState.errors.workplace;
  return (
    <SettingsCard title={t('workingHours')}>
      <WorkingDays form={form} />
      <div className="grid grid-cols-3 gap-4 max-[56.25rem]:grid-cols-1">
        <TimeField
          form={form}
          name="workplace.workStart"
          label={t('startTime')}
          error={errors?.workStart && t('timeRequired')}
        />
        <TimeField
          form={form}
          name="workplace.workEnd"
          label={t('endTime')}
          error={errors?.workEnd && t('endAfterStart')}
        />
        <Field
          label={t('gracePeriod')}
          required
          help={t('gracePeriodHelp')}
          error={errors?.gracePeriodMinutes && t('numberRange', { max: MAX_GRACE_PERIOD_MINUTES })}
        >
          {(control) => (
            <Input
              type="number"
              min={0}
              max={MAX_GRACE_PERIOD_MINUTES}
              dir="ltr"
              {...control}
              {...form.register('workplace.gracePeriodMinutes', { valueAsNumber: true })}
            />
          )}
        </Field>
      </div>
    </SettingsCard>
  );
}
