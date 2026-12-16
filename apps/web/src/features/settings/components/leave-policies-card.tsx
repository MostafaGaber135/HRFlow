// Days per year for each leave type, and the two policy switches: carry over, and a medical report for sick leave.
import { MAX_YEARLY_ALLOWANCE_DAYS, POLICY_LEAVE_TYPES } from '@hrflow/shared';
import { useId } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Switch } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDays } from '@/lib/calendar-format';
import type { SettingsForm } from '../hooks/use-settings-form';
import { SettingsCard } from './settings-card';

interface PolicySwitchProps {
  form: SettingsForm;
  name: 'leavePolicy.carryOverEnabled' | 'leavePolicy.medicalReportRequired';
  title: string;
  detail: string;
}

function PolicySwitch({ form, name, title, detail }: PolicySwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Controller
        control={form.control}
        name={name}
        render={({ field: { value, onChange } }) => (
          <Switch
            id={id}
            checked={value}
            onCheckedChange={onChange}
            aria-describedby={`${id}-detail`}
            className="mt-px"
          />
        )}
      />
      <span className="grid leading-[1.4]">
        <label htmlFor={id} className="cursor-pointer font-bold">
          {title}
        </label>
        <small id={`${id}-detail`} className="text-ink-muted">
          {detail}
        </small>
      </span>
    </div>
  );
}

function Allowances({ form }: { form: SettingsForm }) {
  const { t } = useTranslation(['settings', 'attendance']);
  const errors = form.formState.errors.leavePolicy?.allowances;
  return (
    <div className="grid grid-cols-3 gap-4 max-phone:grid-cols-1">
      {POLICY_LEAVE_TYPES.map((type) => (
        <Field
          key={type}
          label={t('daysPerYear', { type: t(`attendance:leaveType.${type}`) })}
          error={errors?.[type] && t('numberRange', { max: MAX_YEARLY_ALLOWANCE_DAYS })}
        >
          {(control) => (
            <Input
              type="number"
              min={0}
              max={MAX_YEARLY_ALLOWANCE_DAYS}
              dir="ltr"
              {...control}
              {...form.register(`leavePolicy.allowances.${type}`, { valueAsNumber: true })}
            />
          )}
        </Field>
      ))}
    </div>
  );
}

export function LeavePoliciesCard({ form, maxDays }: { form: SettingsForm; maxDays: number }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  return (
    <SettingsCard title={t('leavePolicies')}>
      <Allowances form={form} />
      <PolicySwitch
        form={form}
        name="leavePolicy.carryOverEnabled"
        title={t('carryOver')}
        detail={t('carryOverMax', { days: formatDays(maxDays, locale) })}
      />
      <PolicySwitch
        form={form}
        name="leavePolicy.medicalReportRequired"
        title={t('medicalReport')}
        detail={t('medicalReportDetail')}
      />
    </SettingsCard>
  );
}
