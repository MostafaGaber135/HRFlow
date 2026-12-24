// How the company's payroll is worked out: one day's pay, rounding, lateness, and the paid part of sick and maternity
// leave. They are the company's choices; the page never says they follow the law.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  DAILY_RATE_METHODS,
  LATENESS_RULES,
  PAYROLL_ROUNDINGS,
  payrollSettingsSchema,
  type PayrollSettings,
} from '@hrflow/shared';
import { Scale } from 'lucide-react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { Select, type SelectOption } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import { usePayrollSettings, useSavePayrollSettings } from '../api/payroll-api';
import { useCanChangePayroll } from '../hooks/use-can-change';
import { PayrollLoadError } from './payroll-load-error';

type Form = UseFormReturn<PayrollSettings>;

interface ChoiceProps {
  form: Form;
  name: 'dailyRate' | 'rounding' | 'lateness';
  options: readonly SelectOption[];
  disabled: boolean;
}

function Choice({ form, name, options, disabled }: ChoiceProps) {
  const { t } = useTranslation('payroll');
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field label={t(`settings.${name}`)} help={t(`settings.${name}Help`)}>
          {(control) => (
            <Select
              {...control}
              value={field.value}
              onValueChange={field.onChange}
              options={options}
              disabled={disabled}
            />
          )}
        </Field>
      )}
    />
  );
}

function Percent({
  form,
  name,
  disabled,
}: {
  form: Form;
  name: 'sickPayPercent' | 'maternityPayPercent';
  disabled: boolean;
}) {
  const { t } = useTranslation('payroll');
  return (
    <Field
      label={t(`settings.${name}`)}
      required
      help={t('settings.percentHelp')}
      error={form.formState.errors[name] && t('settings.percentInvalid')}
    >
      {(control) => (
        <Input
          {...control}
          type="number"
          dir="ltr"
          disabled={disabled}
          {...form.register(name, { valueAsNumber: true })}
        />
      )}
    </Field>
  );
}

function SettingsFields({ form, disabled }: { form: Form; disabled: boolean }) {
  const { t } = useTranslation('payroll');
  const choice = { form, disabled };
  return (
    <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
      <Choice
        {...choice}
        name="dailyRate"
        options={DAILY_RATE_METHODS.map((value) => ({
          value,
          label: t(`settings.dailyRates.${value}`),
        }))}
      />
      <Choice
        {...choice}
        name="rounding"
        options={PAYROLL_ROUNDINGS.map((value) => ({
          value,
          label: t(`settings.roundings.${value}`),
        }))}
      />
      <Choice
        {...choice}
        name="lateness"
        options={LATENESS_RULES.map((value) => ({
          value,
          label: t(`settings.latenessRules.${value}`),
        }))}
      />
      <div className="max-phone:hidden" />
      <Percent {...choice} name="sickPayPercent" />
      <Percent {...choice} name="maternityPayPercent" />
    </div>
  );
}

function SettingsForm({ settings }: { settings: PayrollSettings }) {
  const { t } = useTranslation('payroll');
  const errorText = useErrorText();
  const canChange = useCanChangePayroll();
  const save = useSavePayrollSettings();
  const form = useForm({ resolver: zodResolver(payrollSettingsSchema), defaultValues: settings });
  const submit = form.handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: (saved) => {
        form.reset(saved);
        notify.success(t('saved'), t('settings.savedDetail'));
      },
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('tabs.settings')}</CardTitle>
      </CardHeader>
      <CardBody>
        <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
          <Note tone="info" icon={Scale}>
            {t('settings.note')}
          </Note>
          <SettingsFields form={form} disabled={!canChange} />
          {canChange ? (
            <Button type="submit" className="justify-self-start" disabled={save.isPending}>
              {t('save')}
            </Button>
          ) : null}
        </form>
      </CardBody>
    </Card>
  );
}

export function SettingsTab() {
  const query = usePayrollSettings();
  if (query.data) return <SettingsForm settings={query.data} />;
  if (query.isError) return <PayrollLoadError onRetry={() => void query.refetch()} />;
  return <Skeleton className="h-80 w-full rounded-lg" />;
}
