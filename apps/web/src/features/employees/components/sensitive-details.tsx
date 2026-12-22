// "Details for leave rules" in the employee drawer (pp.sens): birth date, gender, disability, hazardous or remote
// work and earlier service. Each exists only for one leave rule and may stay unknown; nobody edits their own.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  MAX_PRIOR_SERVICE_MONTHS,
  employeeSensitiveSchema,
  type EmployeeSensitive,
} from '@hrflow/shared';
import { ShieldCheck } from 'lucide-react';
import { Controller, useForm, type Control, type UseFormReturn } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { AuditLink } from '@/features/audit/components/audit-link';
import { useErrorText } from '@/lib/use-error-text';
import { useEmployeeSensitive, useSaveEmployeeSensitive } from '../api/employee-leave-api';
import { EmployeesError } from './employees-table';

const UNKNOWN = 'unknown';

type Flag = 'disability' | 'hardship';

function FlagField({ control, name }: { control: SensitiveControl; name: Flag }) {
  const { t } = useTranslation('employees');
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field label={t(`sensitive.${name}`)} help={t(`sensitive.${name}Help`)}>
          {(fieldControl) => (
            <Select
              {...fieldControl}
              value={field.value === null ? UNKNOWN : String(field.value)}
              onValueChange={(value) => {
                field.onChange(value === UNKNOWN ? null : value === 'true');
              }}
              options={[
                { value: UNKNOWN, label: t('sensitive.unknown') },
                { value: 'true', label: t('sensitive.yes') },
                { value: 'false', label: t('sensitive.no') },
              ]}
            />
          )}
        </Field>
      )}
    />
  );
}

type SensitiveControl = Control<EmployeeSensitive>;

function BirthDateField({ control }: { control: SensitiveControl }) {
  const { t } = useTranslation('employees');
  return (
    <Controller
      control={control}
      name="birthDate"
      render={({ field, fieldState }) => (
        <Field
          label={t('sensitive.birthDate')}
          help={t('sensitive.birthDateHelp')}
          error={fieldState.error && t('sensitive.birthDateInvalid')}
        >
          {(fieldControl) => (
            <DateInput
              {...fieldControl}
              label={t('sensitive.birthDate')}
              value={field.value ?? ''}
              onChange={(value) => {
                field.onChange(value || null);
              }}
            />
          )}
        </Field>
      )}
    />
  );
}

function GenderField({ control }: { control: SensitiveControl }) {
  const { t } = useTranslation('employees');
  return (
    <Controller
      control={control}
      name="gender"
      render={({ field }) => (
        <Field label={t('sensitive.gender')} help={t('sensitive.genderHelp')}>
          {(fieldControl) => (
            <Select
              {...fieldControl}
              value={field.value ?? UNKNOWN}
              onValueChange={(value) => {
                field.onChange(value === UNKNOWN ? null : value);
              }}
              options={[
                { value: UNKNOWN, label: t('sensitive.unknown') },
                { value: 'female', label: t('sensitive.female') },
                { value: 'male', label: t('sensitive.male') },
              ]}
            />
          )}
        </Field>
      )}
    />
  );
}

function PriorServiceField({ form }: { form: UseFormReturn<EmployeeSensitive> }) {
  const { t } = useTranslation('employees');
  return (
    <Field
      label={t('sensitive.priorServiceMonths')}
      help={t('sensitive.priorServiceHelp')}
      error={
        form.formState.errors.priorServiceMonths &&
        t('sensitive.priorServiceInvalid', { max: MAX_PRIOR_SERVICE_MONTHS })
      }
    >
      {(control) => (
        <Input
          {...control}
          type="number"
          dir="ltr"
          min={0}
          max={MAX_PRIOR_SERVICE_MONTHS}
          {...form.register('priorServiceMonths', {
            setValueAs: (value: string) => (value === '' ? null : Number(value)),
          })}
        />
      )}
    </Field>
  );
}

function SensitiveForm({ employeeId, saved }: { employeeId: string; saved: EmployeeSensitive }) {
  const { t } = useTranslation(['employees', 'errors']);
  const errorText = useErrorText();
  const save = useSaveEmployeeSensitive(employeeId);
  const form = useForm<EmployeeSensitive>({
    resolver: zodResolver(employeeSensitiveSchema),
    values: saved,
  });
  const submit = form.handleSubmit((input) => {
    save.mutate(input, {
      onSuccess: () => {
        notify.success(t('sensitive.saved'));
      },
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  });
  return (
    <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
      <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
        <BirthDateField control={form.control} />
        <GenderField control={form.control} />
        <FlagField control={form.control} name="disability" />
        <FlagField control={form.control} name="hardship" />
      </div>
      <PriorServiceField form={form} />
      <div>
        <Button type="submit" variant="outline" disabled={save.isPending}>
          {t('sensitive.save')}
        </Button>
      </div>
    </form>
  );
}

export function SensitiveDetails({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation('employees');
  const query = useEmployeeSensitive(employeeId, true);
  return (
    <section aria-labelledby={`${employeeId}-sensitive`} className="grid gap-3">
      <h3 id={`${employeeId}-sensitive`} className="m-0 text-card-title">
        {t('sensitive.title')}
      </h3>
      <Note tone="info" icon={ShieldCheck}>
        <Trans t={t} i18nKey="sensitive.privacy" components={{ a: <AuditLink /> }} />
      </Note>
      {query.isSuccess ? (
        <SensitiveForm employeeId={employeeId} saved={query.data} />
      ) : query.isPending ? (
        <Skeleton className="h-40" />
      ) : (
        // Never an empty form after a failed read: saving it would erase what is stored.
        <EmployeesError onRetry={() => void query.refetch()} />
      )}
    </section>
  );
}
