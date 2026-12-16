// /forgot-password: asks for the e-mail address, then says the same thing whether or not it has an account.
// The design has no screen for it; it reuses the sign-in card.
import { Link } from '@tanstack/react-router';
import { Mail, MailCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { InputWithIcon } from '@/components/ui/input';
import { AuthLayout } from '../components/auth-layout';
import { fieldMessage } from '../field-message';
import { useForgotPasswordForm } from '../hooks/use-password-links';

function BackToSignIn() {
  const { t } = useTranslation('auth');
  return (
    <Button asChild variant="ghost">
      <Link to="/login">{t('backToSignIn')}</Link>
    </Button>
  );
}

function ForgotPasswordForm({ state }: { state: ReturnType<typeof useForgotPasswordForm> }) {
  const { t } = useTranslation('auth');
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <Field
        className="gap-(--auth-label-gap)"
        label={t('email')}
        error={fieldMessage(state.form.formState.errors.email, state.messages.email)}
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
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('sendLink')}
      </Button>
      <BackToSignIn />
    </form>
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation('auth');
  const state = useForgotPasswordForm();
  return (
    <AuthLayout title={t('forgotTitle')} subtitle={t('forgotSubtitle')} keepSubtitle>
      {state.sentTo ? (
        <EmptyState
          icon={MailCheck}
          title={t('linkSentTitle')}
          description={t('linkSentBody', { email: state.sentTo })}
          action={<BackToSignIn />}
        />
      ) : (
        <ForgotPasswordForm state={state} />
      )}
    </AuthLayout>
  );
}
