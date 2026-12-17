// The add/edit drawer from the prototype: Arabic and English names, email, mobile, department and role side
// by side, hire date and the "Active account" switch; Cancel and "Add and send invite" / Save in the footer.
import type { EmployeeFormOptions, EmployeeInput, EmployeeRow } from '@hrflow/shared';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PhoneField } from '@/components/ui/phone-field';
import { Combobox } from '@/components/ui/combobox';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { fieldMessage } from '@/features/auth/field-message';
import { useIsSelf } from '../hooks/use-is-self';
import { initialValues, useEmployeeForm } from '../hooks/use-employee-form';
import { CreateDepartment } from './create-department';
import { EmployeesError } from './employees-table';
import { needsArabicHint } from '@/lib/arabic-name';
import { DateInput } from '@/components/ui/date-input';

const FORM_ID = 'employee-form';
const FIELD_COUNT = 6;

interface EmployeeDrawerProps {
  /** undefined: closed; null: adding; a row: editing it. */
  employee: EmployeeRow | null | undefined;
  options: EmployeeFormOptions | undefined;
  /** Set when the departments and roles could not be loaded. */
  onRetryOptions: (() => void) | undefined;
  onClose: () => void;
}

/** The form takes its first department and role when it appears, so it waits for them. */
function FormPending({ onRetry }: { onRetry: (() => void) | undefined }) {
  if (onRetry) return <EmployeesError onRetry={onRetry} />;
  return (
    <div aria-busy="true" className="grid gap-4">
      {Array.from({ length: FIELD_COUNT }, (_, index) => (
        <Skeleton key={index} className="h-10" />
      ))}
    </div>
  );
}

export function EmployeeDrawer(props: EmployeeDrawerProps) {
  const { employee, options, onRetryOptions, onClose } = props;
  const { t } = useTranslation(['employees', 'common']);
  const { locale } = useLocale();
  const open = employee !== undefined;
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={employee ? t('editTitle') : t('addTitle')}
      closeLabel={t('common:close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" form={FORM_ID} disabled={!options}>
            {employee ? t('submitSave') : t('submitAdd')}
          </Button>
        </>
      }
    >
      {options ? (
        <EmployeeForm
          key={employee?.id ?? 'new'}
          defaults={initialValues(options, employee ?? undefined, locale)}
          employeeId={employee?.id}
          options={options}
          onDone={onClose}
        />
      ) : (
        <FormPending onRetry={onRetryOptions} />
      )}
    </Drawer>
  );
}

interface EmployeeFormProps {
  defaults: EmployeeInput;
  employeeId: string | undefined;
  options: EmployeeFormOptions;
  onDone: () => void;
}

function EmployeeForm({ defaults, employeeId, options, onDone }: EmployeeFormProps) {
  const { form, submit, messages } = useEmployeeForm(defaults, employeeId, onDone);
  const isSelf = useIsSelf()(employeeId);
  const { errors } = form.formState;
  return (
    <form id={FORM_ID} noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
      <NameFields form={form} messages={messages} errors={errors} />
      <ContactFields form={form} messages={messages} errors={errors} />
      <div className="grid grid-cols-2 gap-4">
        <OrganisationFields form={form} options={options} isSelf={isSelf} />
      </div>
      <HireAndStatusFields form={form} isSelf={isSelf} isNew={!employeeId} />
    </form>
  );
}

type Form = ReturnType<typeof useEmployeeForm>['form'];
type Messages = ReturnType<typeof useEmployeeForm>['messages'];

interface FieldGroupProps {
  form: Form;
  messages: Messages;
  errors: Form['formState']['errors'];
}

function NameFields({ form, messages, errors }: FieldGroupProps) {
  const { t } = useTranslation(['employees', 'common']);
  return (
    <>
      <Field
        label={t('nameAr')}
        help={needsArabicHint(form.watch('nameAr')) ? t('common:arabicNameHint') : undefined}
        error={fieldMessage(errors.nameAr, messages.nameAr)}
      >
        {(control) => (
          <Input {...control} {...form.register('nameAr')} placeholder={t('nameArPlaceholder')} />
        )}
      </Field>
      <Field label={t('nameEn')}>
        {(control) => (
          <Input
            {...control}
            {...form.register('nameEn')}
            dir="ltr"
            placeholder={t('nameEnPlaceholder')}
          />
        )}
      </Field>
    </>
  );
}

function ContactFields({ form, messages, errors }: FieldGroupProps) {
  const { t } = useTranslation('employees');
  return (
    <>
      <Field label={t('email')} error={fieldMessage(errors.email, messages.email)}>
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            dir="ltr"
            placeholder={t('emailPlaceholder')}
          />
        )}
      </Field>
      <PhoneField control={form.control} name="phone" label={t('mobile')} />
    </>
  );
}

function OrganisationFields({
  form,
  options,
  isSelf,
}: {
  form: Form;
  options: EmployeeFormOptions | undefined;
  isSelf: boolean;
}) {
  return (
    <>
      <DepartmentField form={form} options={options} />
      <RoleField form={form} options={options} isSelf={isSelf} />
    </>
  );
}

/** Searchable; an empty list offers "Create department" to those who manage the company. */
function DepartmentField({
  form,
  options,
}: {
  form: Form;
  options: EmployeeFormOptions | undefined;
}) {
  const { t } = useTranslation(['employees', 'common']);
  const { locale } = useLocale();
  return (
    <Controller
      control={form.control}
      name="departmentId"
      render={({ field, fieldState }) => (
        <Field
          label={t('department')}
          error={fieldState.error ? t('common:noDepartments') : undefined}
        >
          {(control) => (
            <Combobox
              {...control}
              value={field.value}
              onValueChange={field.onChange}
              searchLabel={t('common:searchDepartments')}
              emptyText={
                options?.departments.length ? t('common:noMatches') : t('common:noDepartments')
              }
              emptyAction={<CreateDepartment onCreated={field.onChange} />}
              placeholder={t('common:noDepartments')}
              options={(options?.departments ?? []).map((department) => ({
                value: department.id,
                label: department.name[locale],
                keywords: [department.name.ar, department.name.en],
              }))}
            />
          )}
        </Field>
      )}
    />
  );
}

function RoleField({
  form,
  options,
  isSelf,
}: {
  form: Form;
  options: EmployeeFormOptions | undefined;
  isSelf: boolean;
}) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  return (
    <Controller
      control={form.control}
      name="roleId"
      render={({ field }) => (
        <Field label={t('role')} help={isSelf ? t('ownRoleLocked') : undefined}>
          {(control) => (
            // Your own role is shown but locked, so the form keeps sending the current one unchanged.
            <Select
              {...control}
              disabled={isSelf}
              value={field.value}
              onValueChange={field.onChange}
              options={(options?.roles ?? []).map((role) => ({
                value: role.id,
                label: role.name[locale],
              }))}
            />
          )}
        </Field>
      )}
    />
  );
}

/** Not in the design: the job title on the profile page, and the language of the invite and of the new account. */
function JobFields({ form, isNew }: { form: Form; isNew: boolean }) {
  const { t } = useTranslation(['employees', 'common']);
  return (
    <div className={isNew ? 'grid grid-cols-2 gap-4' : undefined}>
      <Field label={t('jobTitle')}>
        {(control) => (
          <Input
            {...control}
            {...form.register('jobTitle')}
            placeholder={t('jobTitlePlaceholder')}
          />
        )}
      </Field>
      {isNew ? (
        <Controller
          control={form.control}
          name="locale"
          render={({ field }) => (
            <Field label={t('inviteLanguage')}>
              {(control) => (
                <Select
                  {...control}
                  value={field.value ?? 'ar'}
                  onValueChange={field.onChange}
                  options={[
                    { value: 'ar', label: t('common:languageArabic') },
                    { value: 'en', label: t('common:languageEnglish') },
                  ]}
                />
              )}
            </Field>
          )}
        />
      ) : null}
    </div>
  );
}

function HireDateField({ form }: { form: Form }) {
  const { t } = useTranslation('employees');
  return (
    <Controller
      control={form.control}
      name="joinedOn"
      render={({ field }) => (
        <Field label={t('hireDate')}>
          {(control) => (
            <DateInput
              {...control}
              label={t('hireDate')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        </Field>
      )}
    />
  );
}

function HireAndStatusFields({
  form,
  isSelf,
  isNew,
}: {
  form: Form;
  isSelf: boolean;
  isNew: boolean;
}) {
  const { t } = useTranslation('employees');
  return (
    <>
      <HireDateField form={form} />
      <JobFields form={form} isNew={isNew} />
      <Controller
        control={form.control}
        name="active"
        render={({ field }) => (
          <label className="flex items-start gap-3">
            <Switch
              className="mt-px"
              checked={field.value}
              disabled={isSelf}
              onCheckedChange={field.onChange}
            />
            <span className="grid leading-[1.4]">
              <b>{t('activeAccount')}</b>
              <small className="text-ink-muted">
                {isSelf ? t('ownAccountLocked') : t('activeAccountHelp')}
              </small>
            </span>
          </label>
        )}
      />
    </>
  );
}
