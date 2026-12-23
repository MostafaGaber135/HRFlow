// Form state for the add/edit drawer, validated by the shared employeeInputSchema. Opening for "add" starts
// from today's date, no department and the Employee role; "edit" starts from the row. A submit that the form
// refuses always says so: every field shows its own message, and a toast points at them.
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
      email: employee.email ?? '',
      phone: employee.phone ?? '',
      departmentId: employee.department?.id ?? null,
      roleId: employee.role.id,
      managerId: employee.manager?.id ?? null,
      joinedOn: employee.joinedOn,
      jobTitle: employee.jobTitle ?? '',
      active: employee.status !== 'inactive',
    };
  return {
    nameAr: '',
    nameEn: '',
    email: '',
    phone: '',
    // Chosen on purpose: a new company may have no departments, and a person may belong to none.
    departmentId: null,
    roleId: options?.roles.find((role) => role.key === 'employee')?.id ?? '',
    managerId: null,
    joinedOn: isoDateInTimeZone(new Date(), DEFAULT_TIME_ZONE),
    active: true,
    jobTitle: '',
    // The admin's own language unless they choose the other one for this person.
    locale: inviteLocale,
  };
}

/** What each field says when it is refused: Zod's own messages are English-only. */
function useEmployeeMessages() {
  const { t } = useTranslation(['employees', 'validation']);
  return {
    nameAr: t('employees:nameRequired'),
    nameEn: t('employees:nameTooLong'),
    email: t('validation:emailInvalid'),
    /** Empty: PhoneField names the chosen country in its own text. */
    phone: '',
    jobTitle: t('employees:jobTitleTooLong'),
    departmentId: t('employees:departmentInvalid'),
    roleId: t('employees:roleRequired'),
    managerId: t('employees:lineManagerInvalid'),
    joinedOn: t('employees:hireDateRequired'),
    locale: t('employees:inviteLanguageRequired'),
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
  const messages = useEmployeeMessages();
  const showServerError = useServerErrors(form.setError, messages);
  const addedDetail = (row: EmployeeRow) =>
    row.status === 'invited'
      ? t('employees:inviteSent', { name: row.name[locale] })
      : row.name[locale];
  const refused = () => {
    notify.danger(t('employees:fixFields'));
  };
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
  }, refused);
  return { form, submit, pending: save.isPending, messages };
}
