// Company sign-up card body from the prototype: company name, full name, work email (LTR), password and team
// size, the password's strength and rule checklist across both columns, terms checkbox and the primary button.
import { TEAM_SIZES } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { useId, type ReactNode } from 'react';
import { Controller } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NewPasswordField } from '@/components/ui/new-password-field';
import { PasswordStrength } from '@/components/ui/password-strength';
import { RequiredMark } from '@/components/ui/required-legend';
import { Select } from '@/components/ui/select';
import { formatNumberRange } from '@/lib/bidi';
import { fieldMessage } from '../field-message';
import type { useSignUpForm } from '../hooks/use-sign-up-form';

type SignUpFormState = ReturnType<typeof useSignUpForm>;

function TeamSizeField({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  return (
    <Controller
      control={state.form.control}
      name="teamSize"
      render={({ field }) => (
        <Field className="gap-(--auth-label-gap)" label={t('teamSize')}>
          {(control) => (
            <Select
              {...control}
              name={field.name}
              value={field.value}
              onValueChange={field.onChange}
              options={TEAM_SIZES.map((size) => ({ value: size, label: formatNumberRange(size) }))}
            />
          )}
        </Field>
      )}
    />
  );
}

function PasswordAndTeamSize({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  const rulesId = useId();
  const password = state.form.watch('password');
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-(--auth-label-gap)">
      <NewPasswordField
        fieldClassName="gap-(--auth-label-gap)"
        label={t('password')}
        error={fieldMessage(errors.password, state.messages.password)}
        password={password}
        rulesId={rulesId}
        {...state.form.register('password')}
      />
      <TeamSizeField state={state} />
      <div className="col-span-2">
        <PasswordStrength
          id={rulesId}
          password={password}
          error={fieldMessage(errors.password, state.messages.password)}
        />
      </div>
    </div>
  );
}

/** Opens beside the form, so nothing typed is lost. */
function LegalLink({ to, children }: { to: '/terms' | '/privacy'; children?: ReactNode }) {
  return (
    <Link
      to={to}
      target="_blank"
      className="font-semibold text-primary underline underline-offset-2 hover:no-underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {children}
    </Link>
  );
}

function AcceptTerms({ state }: { state: SignUpFormState }) {
  const { t } = useTranslation('auth');
  const error = state.form.formState.errors.acceptTerms;
  const checkboxId = useId();
  const errorId = useId();
  return (
    <div className="grid gap-(--auth-terms-gap)">
      <label htmlFor={checkboxId} className="flex items-center gap-2.5 coarse:min-h-11">
        <Controller
          control={state.form.control}
          name="acceptTerms"
          render={({ field }) => (
            <Checkbox
              id={checkboxId}
              checked={field.value}
              aria-required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onCheckedChange={(checked) => {
                field.onChange(checked === true);
              }}
            />
          )}
        />
        <span className="text-body-sm">
          <Trans
            t={t}
            i18nKey="acceptTerms"
            components={{ terms: <LegalLink to="/terms" />, privacy: <LegalLink to="/privacy" /> }}
          />
          <RequiredMark />
        </span>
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
      required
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
        required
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
        required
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
      data-long-form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <IdentityFields state={state} />
      <PasswordAndTeamSize state={state} />
      <AcceptTerms state={state} />
      <Button
        type="submit"
        size="lg"
        className="mt-(--auth-submit-gap) h-(--auth-button-h)"
        disabled={state.pending}
      >
        {t('createCompany')}
      </Button>
    </form>
  );
}
