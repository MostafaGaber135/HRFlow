// Sign-in card body from the prototype: email (LTR) with mail icon, password with lock icon, remember me,
// show/hide password, and the large primary button. State comes from useSignInForm.
import { Lock, Mail } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { InputWithIcon } from '@/components/ui/input';
import { fieldMessage } from '../field-message';
import { RevealPasswordButton } from './reveal-password-button';
import type { useSignInForm } from '../hooks/use-sign-in-form';

type SignInFormState = ReturnType<typeof useSignInForm>;

const LINK_CLASS =
  'text-label text-primary no-underline hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';

function RememberAndReveal({
  state,
  revealed,
  onReveal,
}: {
  state: SignInFormState;
  revealed: boolean;
  onReveal: () => void;
}) {
  const { t } = useTranslation('auth');
  const checkboxId = useId();
  return (
    <div className="flex items-center justify-between">
      <label htmlFor={checkboxId} className="flex items-center gap-2">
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
      <RevealPasswordButton revealed={revealed} onToggle={onReveal} />
    </div>
  );
}

function EmailField({ state }: { state: SignInFormState }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <Field
      className="gap-(--auth-label-gap)"
      label={t('email')}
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

function CredentialFields({ state, revealed }: { state: SignInFormState; revealed: boolean }) {
  const { t } = useTranslation('auth');
  const { errors } = state.form.formState;
  return (
    <>
      <EmailField state={state} />
      <Field
        className="gap-(--auth-label-gap)"
        label={t('password')}
        labelAction={
          <Link to="/forgot-password" className={LINK_CLASS}>
            {t('forgotPassword')}
          </Link>
        }
        error={fieldMessage(errors.password, state.messages.password)}
      >
        {(control) => (
          <InputWithIcon
            {...control}
            {...state.form.register('password')}
            icon={Lock}
            type={revealed ? 'text' : 'password'}
            dir="ltr"
            autoComplete="current-password"
          />
        )}
      </Field>
    </>
  );
}

export function SignInForm({ state }: { state: SignInFormState }) {
  const { t } = useTranslation('auth');
  const [revealed, setRevealed] = useState(false);
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <CredentialFields state={state} revealed={revealed} />
      <RememberAndReveal
        state={state}
        revealed={revealed}
        onReveal={() => {
          setRevealed((value) => !value);
        }}
      />
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('signIn')}
      </Button>
    </form>
  );
}
