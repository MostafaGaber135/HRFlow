// Sign-in card body from the prototype: email (LTR) with mail icon, password with lock icon, remember me,
// and the large primary button. The eye inside the password field shows or hides it. State comes from useSignInForm.
import { Lock, Mail } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { InputWithIcon } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { fieldMessage } from '../field-message';
import type { useSignInForm } from '../hooks/use-sign-in-form';

type SignInFormState = ReturnType<typeof useSignInForm>;

const LINK_CLASS =
  'tap text-label text-primary no-underline hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

function RememberMe({ state }: { state: SignInFormState }) {
  const { t } = useTranslation('auth');
  const checkboxId = useId();
  return (
    <label htmlFor={checkboxId} className="flex w-fit items-center gap-2.5 coarse:min-h-11">
      <Controller
        control={state.form.control}
        name="remember"
        render={({ field }) => (
          <Checkbox
            id={checkboxId}
            checked={field.value}
            onCheckedChange={(checked) => {
              field.onChange(checked === true);
            }}
          />
        )}
      />
      <span className="text-body-sm">{t('rememberMe')}</span>
    </label>
  );
}

function EmailField({ state }: { state: SignInFormState }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <Field
      className="gap-(--auth-label-gap)"
      label={t('email')}
      required
      error={fieldMessage(errors.email, state.messages.email)}
    >
      {(control) => (
        <InputWithIcon
          {...control}
          {...state.form.register('email')}
          icon={Mail}
          type="email"
          dir="ltr"
          autoComplete="username"
          placeholder={t('emailPlaceholder')}
        />
      )}
    </Field>
  );
}

interface SignInFormProps {
  state: SignInFormState;
  /** False where the server sends no e-mail, and so no code for a new password. */
  canReset: boolean;
}

function CredentialFields({ state, canReset }: SignInFormProps) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <>
      <EmailField state={state} />
      <Field
        className="gap-(--auth-label-gap)"
        label={t('password')}
        required
        labelAction={
          canReset ? (
            <Link to="/forgot-password" className={LINK_CLASS}>
              {t('forgotPassword')}
            </Link>
          ) : undefined
        }
        error={fieldMessage(errors.password, state.messages.password)}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...state.form.register('password')}
            icon={Lock}
            autoComplete="current-password"
          />
        )}
      </Field>
    </>
  );
}

export function SignInForm({ state, canReset }: SignInFormProps) {
  const { t } = useTranslation('auth');
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <CredentialFields state={state} canReset={canReset} />
      <RememberMe state={state} />
      <Button
        type="submit"
        size="lg"
        className="mt-(--auth-submit-gap) h-(--auth-button-h)"
        disabled={state.pending}
      >
        {t('signIn')}
      </Button>
    </form>
  );
}
