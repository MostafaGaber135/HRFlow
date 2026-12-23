// The line manager in the add/edit form: "No line manager" first, then the active people except the person being
// edited. The server also refuses somebody who already reports to them.
import type { EmployeeFormOptions, EmployeeRow } from '@hrflow/shared';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Combobox } from '@/components/ui/combobox';
import { Field } from '@/components/ui/field';
import { fieldMessage } from '@/features/auth/field-message';
import type { useEmployeeForm } from '../hooks/use-employee-form';

const NO_MANAGER = 'none';

interface LineManagerFieldProps extends Pick<
  ReturnType<typeof useEmployeeForm>,
  'form' | 'messages'
> {
  options: EmployeeFormOptions;
  employee: EmployeeRow | undefined;
}

function useManagerOptions(options: EmployeeFormOptions, employee: EmployeeRow | undefined) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const current = employee?.manager;
  const listed = options.managers.some((person) => person.id === current?.id);
  // Somebody who was deactivated since is not offered any more, but the form still names them.
  const people = current && !listed ? [current, ...options.managers] : options.managers;
  return [
    { value: NO_MANAGER, label: t('noLineManager') },
    ...people
      .filter((person) => person.id !== employee?.id)
      .map(({ id, name }) => ({ value: id, label: name[locale], keywords: [name.ar, name.en] })),
  ];
}

export function LineManagerField({ form, messages, options, employee }: LineManagerFieldProps) {
  const { t } = useTranslation(['employees', 'common']);
  const choices = useManagerOptions(options, employee);
  return (
    <Controller
      control={form.control}
      name="managerId"
      render={({ field, fieldState }) => (
        <Field
          label={t('lineManager')}
          help={t('lineManagerHelp')}
          error={fieldMessage(fieldState.error, messages.managerId)}
        >
          {(control) => (
            <Combobox
              {...control}
              value={field.value ?? NO_MANAGER}
              onValueChange={(value) => {
                field.onChange(value === NO_MANAGER ? null : value);
              }}
              searchLabel={t('searchPeople')}
              emptyText={t('common:noMatches')}
              options={choices}
            />
          )}
        </Field>
      )}
    />
  );
}
