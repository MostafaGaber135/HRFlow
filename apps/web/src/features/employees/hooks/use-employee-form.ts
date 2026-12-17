// Form state for the add/edit drawer, validated by the shared employeeInputSchema. Opening for "add" starts
// from today's date, the first department and the Employee role; "edit" starts from the row.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_TIME_ZONE,
  employeeInputSchema,
  isoDateInTimeZone,
  type EmployeeFormOptions,
  type EmployeeInput,
  type EmployeeRow,
  type Locale,
} from '@hrflow/shared';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { useServerErrors } from '@/features/auth/hooks/use-server-errors';
import { useSaveEmployee } from '../api/employees-api';

export function initialValues(
  options: EmployeeFormOptions | undefined,
  employee: EmployeeRow | undefined,
  inviteLocale: Locale,
): EmployeeInput {
  if (employee)
    return {
      nameAr: employee.name.ar,
      nameEn: employee.name.en,
      email: employee.email,
      phone: employee.phone ?? '',
      departmentId: employee.department?.id ?? options?.departments[0]?.id ?? '',
      roleId: employee.role.id,
      joinedOn: employee.joinedOn,
      jobTitle: employee.jobTitle ?? '',
      active: employee.status !== 'inactive',
    };
  return {
    nameAr: '',
    nameEn: '',
    email: '',
    phone: '',
    departmentId: options?.departments[0]?.id ?? '',
    roleId: options?.roles.find((role) => role.key === 'employee')?.id ?? '',
    joinedOn: isoDateInTimeZone(new Date(), DEFAULT_TIME_ZONE),
    active: true,
    jobTitle: '',
    // The admin's own language unless they choose the other one for this person.
    locale: inviteLocale,
  };
}

export function useEmployeeForm(
  defaults: EmployeeInput,
  employeeId: string | undefined,
  onDone: () => void,
) {
  const { t } = useTranslation(['employees', 'validation']);
  const { locale } = useLocale();
  const form = useForm<EmployeeInput>({
    resolver: zodResolver(employeeInputSchema),
    defaultValues: defaults,
  });
  const save = useSaveEmployee();
  const messages = {
    nameAr: t('employees:nameRequired'),
    email: t('validation:emailInvalid'),
    /** Empty: PhoneField names the chosen country in its own text. */
    phone: '',
  };
  const showServerError = useServerErrors(form.setError, messages);
  const addedDetail = (row: EmployeeRow) =>
    row.status === 'invited'
      ? t('employees:inviteSent', { name: row.name[locale] })
      : row.name[locale];
  const submit = form.handleSubmit((input) => {
    save.mutate(
      { id: employeeId, input },
      {
        onSuccess: (row) => {
          if (employeeId) notify.success(t('employees:saved'));
          else notify.success(t('employees:added'), addedDetail(row));
          onDone();
        },
        onError: showServerError,
      },
    );
  });
  return { form, submit, pending: save.isPending, messages };
}
