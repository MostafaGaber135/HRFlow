// Company sign-up card body from the prototype: company name, full name, work email (LTR), password with
// its "At least 8 characters" help, team size, terms checkbox and the large primary button.
import { TEAM_SIZES } from '@hrflow/shared';
import { useId } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Select } from '@/components/ui/select';
import { formatNumberRange } from '@/lib/bidi';
import { fieldMessage } from '../field-message';
import type { useSignUpForm } from '../hooks/use-sign-up-form';

type SignUpFormState = ReturnType<typeof useSignUpForm>;

function PasswordAndTeamSize({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <div className="grid grid-cols-2 gap-4">
      <Field
        className="gap-(--auth-label-gap)"
        label={t('password')}
        help={t('passwordHelp')}
        error={fieldMessage(errors.password, state.messages.password)}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...state.form.register('password')}
            autoComplete="new-password"
            placeholder="••••••••"
          />
        )}
      </Field>
      <Field className="gap-(--auth-label-gap)" label={t('teamSize')}>
        {(control) => (
          <Select {...control} {...state.form.register('teamSize')}>
            {TEAM_SIZES.map((size) => (
              <option key={size} value={size}>
                {formatNumberRange(size)}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

function AcceptTerms({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  const error = state.form.formState.errors.acceptTerms;
  const checkboxId = useId();
  const errorId = useId();
  return (
    <div className="grid gap-(--auth-terms-gap)">
      <label htmlFor={checkboxId} className="flex items-center gap-2">
        <Controller
          control={state.form.control}
          name="acceptTerms"
          render={({ field }) => (
            <Checkbox
              id={checkboxId}
              checked={field.value}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onCheckedChange={(checked) => {
                field.onChange(checked === true);
              }}
            />
          )}
        />
        <span className="text-body-sm">{t('acceptTerms')}</span>
      </label>
      {error ? (
        <span id={errorId} role="alert" className="text-caption font-medium text-danger">
          {state.messages.acceptTerms}
        </span>
      ) : null}
    </div>
  );
}

function WorkEmailField({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <Field
      className="gap-(--auth-label-gap)"
      label={t('workEmail')}
      error={fieldMessage(errors.email, state.messages.email)}
    >
      {(control) => (
        <Input
          {...control}
          {...state.form.register('email')}
          type="email"
          dir="ltr"
          autoComplete="email"
          placeholder={t('emailPlaceholder')}
        />
      )}
    </Field>
  );
}

function IdentityFields({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <>
      <Field
        className="gap-(--auth-label-gap)"
        label={t('companyName')}
        error={fieldMessage(errors.companyName, state.messages.companyName)}
      >
        {(control) => (
          <Input
            {...control}
            {...state.form.register('companyName')}
            autoComplete="organization"
            placeholder={t('companyNamePlaceholder')}
          />
        )}
      </Field>
      <Field
        className="gap-(--auth-label-gap)"
        label={t('fullName')}
        error={fieldMessage(errors.fullName, state.messages.fullName)}
      >
        {(control) => (
          <Input
            {...control}
            {...state.form.register('fullName')}
            autoComplete="name"
            placeholder={t('fullNamePlaceholder')}
          />
        )}
      </Field>
      <WorkEmailField state={state} />
    </>
  );
}

export function SignUpForm({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <IdentityFields state={state} />
      <PasswordAndTeamSize state={state} />
      <AcceptTerms state={state} />
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('createCompany')}
      </Button>
    </form>
  );
}
