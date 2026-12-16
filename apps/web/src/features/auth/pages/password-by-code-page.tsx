// /forgot-password and /accept-invite: address, code from the e-mail, new password, done. Links in our e-mails
// carry the address after "#"; the route moves it into this tab's history entry. The design has no screen for
// these; they reuse the sign-in card.
import { Link, useRouterState } from '@tanstack/react-router';
import { CircleCheck, Lock, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { InputWithIcon } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { isolateLtr, isolateNumbers } from '@/lib/bidi';
import { AuthLayout } from '../components/auth-layout';
import { EmailCodeStep } from '../components/email-code-step';
import { fieldMessage } from '../field-message';
import { usePasswordByCode } from '../hooks/use-password-by-code';
import type { SignInHistoryState } from './sign-in-page';

export type PasswordPath = '/forgot-password' | '/accept-invite';
export interface PasswordHistoryState {
  email?: string;
}

type Flow = ReturnType<typeof usePasswordByCode>;

const COPY = {
  '/forgot-password': {
    title: 'forgotTitle',
    subtitle: 'forgotSubtitle',
    doneTitle: 'passwordSaved',
    doneBody: 'passwordSavedDetail',
  },
  '/accept-invite': {
    title: 'inviteTitle',
    subtitle: 'inviteSubtitle',
    doneTitle: 'accountReady',
    doneBody: 'accountReadyDetail',
  },
} as const;

function EmailStep({ state }: { state: Flow['emailForm'] }) {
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
        {t('sendCode')}
      </Button>
      <Button asChild variant="ghost">
        <Link to="/login">{t('backToSignIn')}</Link>
      </Button>
    </form>
  );
}

function PasswordStep({ state }: { state: Flow['passwordForm'] }) {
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
        label={t('newPassword')}
        help={t('passwordHelp')}
        error={fieldMessage(state.form.formState.errors.password, state.messages.password)}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...state.form.register('password')}
            icon={Lock}
            autoComplete="new-password"
          />
        )}
      </Field>
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('savePassword')}
      </Button>
    </form>
  );
}

function Done({ path, email }: { path: PasswordPath; email: string }) {
  const { t } = useTranslation('auth');
  const prefill: SignInHistoryState = { demoEmail: email };
  return (
    <EmptyState
      tone="success"
      className="px-0 py-4"
      icon={CircleCheck}
      titleAs="h1"
      title={t(COPY[path].doneTitle)}
      description={t(COPY[path].doneBody)}
      action={
        <Button asChild size="lg" className="w-full">
          <Link to="/login" state={prefill as object}>
            {t('signIn')}
          </Link>
        </Button>
      }
    />
  );
}

export function PasswordByCodePage({ path }: { path: PasswordPath }) {
  const { t } = useTranslation('auth');
  const initialEmail = useRouterState({
    select: ({ location }) => (location.state as PasswordHistoryState).email ?? '',
  });
  const flow = usePasswordByCode(initialEmail);
  const { step } = flow;
  if (step.name === 'done')
    return (
      <AuthLayout>
        <Done path={path} email={flow.email} />
      </AuthLayout>
    );
  if (step.name === 'code')
    return (
      <AuthLayout
        title={t('checkEmailTitle')}
        subtitle={isolateNumbers(t('codeSentIfAccount', { email: isolateLtr(flow.email) }))}
        keepSubtitle
      >
        <EmailCodeStep
          challenge={step.challenge}
          verify={flow.verify}
          onBack={flow.startOver}
          backLabel={t('changeEmail')}
        />
      </AuthLayout>
    );
  if (step.name === 'password')
    return (
      <AuthLayout title={t('resetTitle')} subtitle={t('resetSubtitle')} keepSubtitle>
        <PasswordStep state={flow.passwordForm} />
      </AuthLayout>
    );
  return (
    <AuthLayout title={t(COPY[path].title)} subtitle={t(COPY[path].subtitle)} keepSubtitle>
      <EmailStep state={flow.emailForm} />
    </AuthLayout>
  );
}
