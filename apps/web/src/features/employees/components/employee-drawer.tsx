// The add/edit drawer from the prototype: Arabic and English names, email, mobile, department and role side
// by side, hire date and the "Active account" switch; Cancel and "Add and send invite" / Save in the footer.
import {
  NO_DEPARTMENT,
  type EmployeeFormOptions,
  type EmployeeInput,
  type EmployeeRow,
} from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useShownNames } from '@/features/demo/use-shown-names';
import { RequiredLegend } from '@/components/ui/required-legend';
import { PhoneField } from '@/components/ui/phone-field';
import { Combobox } from '@/components/ui/combobox';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { fieldMessage } from '@/features/auth/field-message';
import { useIsSelf } from '../hooks/use-is-self';
import { initialValues, useEmployeeForm } from '../hooks/use-employee-form';
import { CreateDepartment, useCreateDepartment } from './create-department';
import { LineManagerField } from './line-manager-field';
import { EmployeesError } from './employees-table';
import { needsArabicHint } from '@/lib/arabic-name';
import { Ltr } from '@/lib/bidi';
import { DateInput } from '@/components/ui/date-input';
import { useCan } from '@/features/authorization/can';
import { LeaveAccountPanel } from './leave-account-panel';
import { SensitiveDetails } from './sensitive-details';

const FORM_ID = 'employee-form';
const FIELD_COUNT = 7;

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
          employee={employee ?? undefined}
          options={options}
          onDone={onClose}
        />
      ) : (
        <FormPending onRetry={onRetryOptions} />
      )}
      {employee ? <LeaveDetails key={`leave-${employee.id}`} employeeId={employee.id} /> : null}
    </Drawer>
  );
}

/** The leave-rules sections, each for its own permission. Not on your own record: HR cannot change their own. */
function LeaveDetails({ employeeId }: { employeeId: string }) {
  const sensitive = useCan('pp.sens');
  const account = useCan('lv.pol');
  const isSelf = useIsSelf()(employeeId);
  if (isSelf || (!sensitive && !account)) return null;
  return (
    <div className="mt-6 grid gap-6 border-t border-border pt-5">
      {sensitive ? <SensitiveDetails employeeId={employeeId} /> : null}
      {account ? <LeaveAccountPanel employeeId={employeeId} /> : null}
    </div>
  );
}

interface EmployeeFormProps {
  defaults: EmployeeInput;
  /** The person being edited; undefined while adding one. */
  employee: EmployeeRow | undefined;
  options: EmployeeFormOptions;
  onDone: () => void;
}

/** Why a field is shown but cannot be changed; undefined leaves it open. The server refuses the same changes. */
interface AccessLocks {
  email?: string;
  /** Your own address: changed on the profile page, which asks for the password and a code. */
  emailOnProfile?: boolean;
  role?: string;
  status?: string;
}

function useAccessLocks(employee: EmployeeRow | undefined): AccessLocks {
  const { t } = useTranslation('employees');
  const isSelf = useIsSelf()(employee?.id);
  if (isSelf)
    return {
      email: t('ownEmailLocked'),
      emailOnProfile: true,
      role: t('ownRoleLocked'),
      status: t('ownAccountLocked'),
    };
  if (!employee?.isOwner) return {};
  const reason = t('ownerLocked');
  return { email: reason, role: reason, status: reason };
}

function EmployeeForm({ defaults, employee, options, onDone }: EmployeeFormProps) {
  const { form, submit, messages } = useEmployeeForm(defaults, employee?.id, onDone);
  const locks = useAccessLocks(employee);
  const { errors } = form.formState;
  return (
    <form id={FORM_ID} noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <RequiredLegend />
        {employee?.employeeNumber ? <EmployeeNumber value={employee.employeeNumber} /> : null}
      </div>
      <NameFields form={form} messages={messages} errors={errors} />
      <ContactFields
        form={form}
        messages={messages}
        errors={errors}
        locked={locks.email}
        onProfile={locks.emailOnProfile ?? false}
      />
      <div className="grid grid-cols-2 gap-4">
        <OrganisationFields form={form} messages={messages} options={options} locked={locks.role} />
      </div>
      <LineManagerField form={form} messages={messages} options={options} employee={employee} />
      <HireAndStatusFields
        form={form}
        messages={messages}
        locked={locks.status}
        isNew={!employee}
      />
    </form>
  );
}

/** Given by the database when the person was added; never changed. */
function EmployeeNumber({ value }: { value: string }) {
  const { t } = useTranslation('employees');
  return (
    <span className="text-body-sm text-ink-muted">
      {t('employeeNumber')}:{' '}
      <b className="text-ink">
        <Ltr>{value}</Ltr>
      </b>
    </span>
  );
}

type Form = ReturnType<typeof useEmployeeForm>['form'];
type Messages = ReturnType<typeof useEmployeeForm>['messages'];

interface FieldGroupProps {
  form: Form;
  messages: Messages;
  errors: Form['formState']['errors'];
}

/** `locked`: the reason the field cannot be changed, if it cannot. */
type Lockable<Props> = Props & { locked: string | undefined };

function NameFields({ form, messages, errors }: FieldGroupProps) {
  const { t } = useTranslation(['employees', 'common']);
  const shown = useShownNames();
  /** In the English demo the Arabic name, which is required, has no field of its own. */
  const nameEn = form.register('nameEn', {
    onChange: (event: { target: { value: string } }) => {
      if (!shown.ar) form.setValue('nameAr', event.target.value);
    },
  });
  return (
    <>
      {shown.ar ? (
        <Field
          label={t('nameAr')}
          required
          help={needsArabicHint(form.watch('nameAr')) ? t('common:arabicNameHint') : undefined}
          error={fieldMessage(errors.nameAr, messages.nameAr)}
        >
          {(control) => (
            <Input {...control} {...form.register('nameAr')} placeholder={t('nameArPlaceholder')} />
          )}
        </Field>
      ) : null}
      {shown.en ? (
        <Field
          label={t('nameEn')}
          required={!shown.ar}
          error={
            fieldMessage(errors.nameEn, messages.nameEn) ??
            (shown.ar ? undefined : fieldMessage(errors.nameAr, messages.nameAr))
          }
        >
          {(control) => (
            <Input {...control} {...nameEn} dir="ltr" placeholder={t('nameEnPlaceholder')} />
          )}
        </Field>
      ) : null}
    </>
  );
}

function ContactFields({
  form,
  messages,
  errors,
  locked,
  onProfile,
}: Lockable<FieldGroupProps> & { onProfile: boolean }) {
  const { t } = useTranslation('employees');
  return (
    <>
      <Field
        label={t('email')}
        required
        labelAction={onProfile ? <ProfileLink /> : undefined}
        help={locked}
        error={fieldMessage(errors.email, messages.email)}
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            // Not `disabled`: the form would leave the address out of what it sends.
            readOnly={locked !== undefined}
            className="read-only:bg-muted read-only:text-ink-muted"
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

function ProfileLink() {
  const { t } = useTranslation('employees');
  return (
    <Link to="/profile" className="tap w-fit text-caption font-medium text-primary hover:underline">
      {t('openProfile')}
    </Link>
  );
}

interface FieldsProps {
  form: Form;
  messages: Messages;
}

interface OptionFieldsProps extends FieldsProps {
  options: EmployeeFormOptions | undefined;
}

function OrganisationFields({ locked, ...props }: Lockable<OptionFieldsProps>) {
  return (
    <>
      <DepartmentField {...props} />
      <RoleField {...props} locked={locked} />
    </>
  );
}

/** "No department" first, then the departments, which can be searched. */
function useDepartmentOptions(options: EmployeeFormOptions | undefined) {
  const { t } = useTranslation('common');
  const { locale } = useLocale();
  const departments = (options?.departments ?? []).map((department) => ({
    value: department.id,
    label: department.name[locale],
    keywords: [department.name.ar, department.name.en],
  }));
  // With no departments at all the list stays empty, so it can offer "Create department".
  if (departments.length === 0) return departments;
  return [{ value: NO_DEPARTMENT, label: t('noDepartment') }, ...departments];
}

/** Optional: "No department" is a choice. An empty list offers "Create department" to those who manage the company. */
function DepartmentField({ form, messages, options }: OptionFieldsProps) {
  const { t } = useTranslation(['employees', 'common']);
  const choices = useDepartmentOptions(options);
  const { allowed, create } = useCreateDepartment();
  return (
    <Controller
      control={form.control}
      name="departmentId"
      render={({ field, fieldState }) => {
        const pick = (value: string) => {
          field.onChange(value === NO_DEPARTMENT ? null : value);
        };
        return (
          <Field
            label={t('department')}
            error={fieldMessage(fieldState.error, messages.departmentId)}
          >
            {(control) => (
              <Combobox
                {...control}
                value={field.value ?? NO_DEPARTMENT}
                onValueChange={pick}
                searchLabel={t('common:searchDepartments')}
                emptyText={choices.length ? t('common:noMatches') : t('common:noDepartments')}
                emptyAction={<CreateDepartment onCreated={pick} />}
                create={
                  allowed
                    ? {
                        label: (name) => t('common:createNamedDepartment', { name }),
                        onCreate: (name) => {
                          create({ nameAr: name, nameEn: '' }, pick);
                        },
                      }
                    : undefined
                }
                placeholder={t('common:noDepartment')}
                options={choices}
              />
            )}
          </Field>
        );
      }}
    />
  );
}

function RoleField({ form, messages, options, locked }: Lockable<OptionFieldsProps>) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  return (
    <Controller
      control={form.control}
      name="roleId"
      render={({ field, fieldState }) => (
        <Field
          label={t('role')}
          required
          help={locked}
          error={fieldMessage(fieldState.error, messages.roleId)}
        >
          {(control) => (
            // Your own role, and the owner's, is shown but locked, so the form keeps sending the current one unchanged.
            <Select
              {...control}
              disabled={locked !== undefined}
              value={field.value}
              onValueChange={field.onChange}
              placeholder={t('rolePlaceholder')}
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

function InviteLanguageField({ form, messages }: FieldsProps) {
  const { t } = useTranslation(['employees', 'common']);
  return (
    <Controller
      control={form.control}
      name="locale"
      render={({ field, fieldState }) => (
        <Field label={t('inviteLanguage')} error={fieldMessage(fieldState.error, messages.locale)}>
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
  );
}

/** Not in the design: the job title on the profile page, and the language of the invite and of the new account. */
function JobFields({ form, messages, isNew }: FieldsProps & { isNew: boolean }) {
  const { t } = useTranslation(['employees', 'common']);
  const { errors } = form.formState;
  return (
    <div className={isNew ? 'grid grid-cols-2 gap-4' : undefined}>
      <Field label={t('jobTitle')} error={fieldMessage(errors.jobTitle, messages.jobTitle)}>
        {(control) => (
          <Input
            {...control}
            {...form.register('jobTitle')}
            placeholder={t('jobTitlePlaceholder')}
          />
        )}
      </Field>
      {isNew ? <InviteLanguageField form={form} messages={messages} /> : null}
    </div>
  );
}

function HireDateField({ form, messages }: FieldsProps) {
  const { t } = useTranslation('employees');
  return (
    <Controller
      control={form.control}
      name="joinedOn"
      render={({ field, fieldState }) => (
        <Field
          label={t('hireDate')}
          required
          error={fieldMessage(fieldState.error, messages.joinedOn)}
        >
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
  messages,
  locked,
  isNew,
}: Lockable<FieldsProps> & { isNew: boolean }) {
  const { t } = useTranslation('employees');
  return (
    <>
      <HireDateField form={form} messages={messages} />
      <JobFields form={form} messages={messages} isNew={isNew} />
      <Controller
        control={form.control}
        name="active"
        render={({ field }) => (
          <label className="flex items-start gap-3">
            <Switch
              className="mt-px"
              checked={field.value}
              disabled={locked !== undefined}
              onCheckedChange={field.onChange}
            />
            <span className="grid leading-[1.4]">
              <b>{t('activeAccount')}</b>
              <small className="text-ink-muted">{locked ?? t('activeAccountHelp')}</small>
            </span>
          </label>
        )}
      />
    </>
  );
}
